import {
  allowInsecureRequests,
  authorizationCodeGrant,
  buildAuthorizationUrl,
  calculatePKCECodeChallenge,
  type Configuration,
  discovery,
  enableNonRepudiationChecks,
  randomNonce,
  randomPKCECodeVerifier,
  randomState,
} from 'openid-client';
import type { PendingAuthorization } from './pending-authorization.js';

export interface MicrosoftOidcOptions {
  issuer: URL;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  allowHttp?: boolean;
}

export interface MicrosoftIdentity {
  oid: string;
  email: string | null;
}

export interface AuthorizationRequest {
  url: URL;
  pending: Omit<PendingAuthorization, 'expiresAt'>;
}

export class MicrosoftIdentityError extends Error {}

export class MicrosoftOidcClient {
  private configuration?: Promise<Configuration>;

  constructor(private readonly options: MicrosoftOidcOptions) {}

  static issuerFor(tenantId: string): URL {
    return new URL(
      `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/v2.0`,
    );
  }

  async startAuthorization(): Promise<AuthorizationRequest> {
    const config = await this.discover();
    const pending = {
      state: randomState(),
      nonce: randomNonce(),
      codeVerifier: randomPKCECodeVerifier(),
    };
    const url = buildAuthorizationUrl(config, {
      redirect_uri: this.options.redirectUri,
      response_type: 'code',
      response_mode: 'query',
      scope: 'openid profile email',
      state: pending.state,
      nonce: pending.nonce,
      code_challenge: await calculatePKCECodeChallenge(pending.codeVerifier),
      code_challenge_method: 'S256',
    });

    return { url, pending };
  }

  async completeAuthorization(
    query: URLSearchParams,
    pending: PendingAuthorization,
  ): Promise<MicrosoftIdentity> {
    const config = await this.discover();
    const callbackUrl = new URL(this.options.redirectUri);
    callbackUrl.search = query.toString();

    const tokens = await authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: pending.codeVerifier,
      expectedState: pending.state,
      expectedNonce: pending.nonce,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    const email = claims?.email ?? claims?.preferred_username;

    if (typeof claims?.oid !== 'string' || claims.oid.length === 0) {
      throw new MicrosoftIdentityError('ID token without oid claim');
    }

    return {
      oid: claims.oid,
      email: typeof email === 'string' ? email.trim().toLowerCase() : null,
    };
  }

  private discover(): Promise<Configuration> {
    this.configuration ??= discovery(
      this.options.issuer,
      this.options.clientId,
      this.options.clientSecret,
      undefined,
      {
        execute: [
          enableNonRepudiationChecks,
          ...(this.options.allowHttp ? [allowInsecureRequests] : []),
        ],
      },
    ).catch((error: unknown) => {
      this.configuration = undefined;
      throw error;
    });

    return this.configuration;
  }
}
