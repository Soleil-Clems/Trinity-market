import { Controller, Get, Inject, Logger, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { Env } from '../../config/env.js';
import { AuthService } from '../auth.service.js';
import { Public } from '../public.decorator.js';
import { readCookie, setRefreshCookie } from '../refresh-cookie.js';
import { MicrosoftAccountService } from './microsoft-account.service.js';
import { MicrosoftOidcClient } from './microsoft-oidc.client.js';
import {
  PENDING_AUTHORIZATION_TTL_MS,
  PendingAuthorizationSealer,
} from './pending-authorization.js';

export const MICROSOFT_OIDC_CLIENT = Symbol('MICROSOFT_OIDC_CLIENT');
export const MICROSOFT_AUTH_COOKIE = 'microsoft_auth';
export const MICROSOFT_AUTH_COOKIE_PATH = '/api/auth/microsoft';

export type MicrosoftSignInError =
  | 'microsoft_unavailable'
  | 'microsoft_cancelled'
  | 'microsoft_invalid_state'
  | 'microsoft_failed'
  | 'microsoft_account_unknown';

@ApiTags('auth')
@Public()
@Controller('auth/microsoft')
export class MicrosoftAuthController {
  private readonly logger = new Logger(MicrosoftAuthController.name);
  private readonly appUrl: string;
  private readonly secureCookie: boolean;

  constructor(
    @Inject(MICROSOFT_OIDC_CLIENT)
    private readonly client: MicrosoftOidcClient | null,
    private readonly sealer: PendingAuthorizationSealer,
    private readonly accounts: MicrosoftAccountService,
    private readonly auth: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.appUrl = config.get('APP_URL', { infer: true });
    this.secureCookie =
      config.get('NODE_ENV', { infer: true }) === 'production';
  }

  @Get()
  @ApiOperation({
    summary: 'Démarre la connexion Microsoft',
    description:
      'À ouvrir dans le navigateur, pas depuis Swagger : redirige vers Microsoft avec PKCE, state et nonce, gardés dans un cookie signé de 10 minutes.',
  })
  @ApiFoundResponse({ description: 'Redirection vers Microsoft Entra ID' })
  async start(@Res() response: Response): Promise<void> {
    if (!this.client) {
      return this.fail(response, 'microsoft_unavailable');
    }

    try {
      const { url, pending } = await this.client.startAuthorization();

      response.cookie(MICROSOFT_AUTH_COOKIE, this.sealer.seal(pending), {
        ...this.pendingCookieOptions(),
        maxAge: PENDING_AUTHORIZATION_TTL_MS,
      });
      response.redirect(302, url.href);
    } catch (error) {
      this.logFailure('start', error);
      this.fail(response, 'microsoft_failed');
    }
  }

  @Get('callback')
  @ApiOperation({
    summary: 'Retour de Microsoft',
    description:
      "Vérifie state, PKCE et l'ID token, rattache le compte créé par un manager, ouvre la session puis redirige vers le front. En cas d'échec, redirige vers /login?error=… sans créer de compte.",
  })
  @ApiFoundResponse({ description: 'Redirection vers le front' })
  async callback(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const pending = this.sealer.open(
      readCookie(request, MICROSOFT_AUTH_COOKIE),
    );
    const query = new URLSearchParams(request.originalUrl.split('?')[1] ?? '');

    response.clearCookie(MICROSOFT_AUTH_COOKIE, this.pendingCookieOptions());

    if (!this.client) {
      return this.fail(response, 'microsoft_unavailable');
    }

    if (query.has('error')) {
      return this.fail(
        response,
        query.get('error') === 'access_denied'
          ? 'microsoft_cancelled'
          : 'microsoft_failed',
      );
    }

    if (!pending || query.get('state') !== pending.state) {
      return this.fail(response, 'microsoft_invalid_state');
    }

    let userId: string | null;

    try {
      userId = await this.accounts.resolveUserId(
        await this.client.completeAuthorization(query, pending),
      );
    } catch (error) {
      this.logFailure('callback', error);
      return this.fail(response, 'microsoft_failed');
    }

    if (!userId) {
      return this.fail(response, 'microsoft_account_unknown');
    }

    const session = await this.auth.openSessionForUser(userId);

    setRefreshCookie(response, session.refreshToken, this.secureCookie);
    response.redirect(302, `${this.appUrl}/`);
  }

  private pendingCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.secureCookie,
      sameSite: 'lax',
      path: MICROSOFT_AUTH_COOKIE_PATH,
    };
  }

  private fail(response: Response, error: MicrosoftSignInError): void {
    response.redirect(302, `${this.appUrl}/login?error=${error}`);
  }

  private logFailure(step: string, error: unknown): void {
    const { error: code, error_description: description } = (error ?? {}) as {
      error?: unknown;
      error_description?: unknown;
    };
    const details = [code, description]
      .filter((value) => typeof value === 'string')
      .join(' - ');

    this.logger.warn(
      `Microsoft sign-in failed at ${step}: ${error instanceof Error ? error.message : String(error)}${details ? ` (${details})` : ''}`,
    );
  }
}
