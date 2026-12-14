import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Env } from '../config/env.js';
import { MailModule } from '../mail/mail.module.js';
import {
  MICROSOFT_OIDC_CLIENT,
  MicrosoftAuthController,
} from './microsoft/microsoft-auth.controller.js';
import { MicrosoftAccountService } from './microsoft/microsoft-account.service.js';
import { MicrosoftOidcClient } from './microsoft/microsoft-oidc.client.js';
import { PendingAuthorizationSealer } from './microsoft/pending-authorization.js';
import { AccessPolicyService } from './access/access-policy.service.js';
import { OwnershipGuard } from './access/ownership.guard.js';
import { RolesGuard } from './access/roles.guard.js';
import { AttemptLimiterService } from './attempt-limiter.service.js';
import { ACCESS_TOKEN_TTL_SECONDS } from './auth.constants.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { MePasswordController } from './me-password.controller.js';
import { PasswordManagementService } from './password-management.service.js';
import { PasswordTokenService } from './password-token.service.js';
import { PasswordService } from './password.service.js';
import { RefreshTokenService } from './refresh-token.service.js';

@Module({
  imports: [
    MailModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController, MePasswordController, MicrosoftAuthController],
  providers: [
    AccessPolicyService,
    AuthService,
    MicrosoftAccountService,
    {
      provide: PendingAuthorizationSealer,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new PendingAuthorizationSealer(
          config.get('JWT_SECRET', { infer: true }),
        ),
    },
    {
      provide: MICROSOFT_OIDC_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const tenantId = config.get('MICROSOFT_TENANT_ID', { infer: true });
        const clientId = config.get('MICROSOFT_CLIENT_ID', { infer: true });
        const clientSecret = config.get('MICROSOFT_CLIENT_SECRET', {
          infer: true,
        });

        return tenantId && clientId && clientSecret
          ? new MicrosoftOidcClient({
              issuer: MicrosoftOidcClient.issuerFor(tenantId),
              clientId,
              clientSecret,
              redirectUri: `${config.get('APP_URL', { infer: true })}/api/auth/microsoft/callback`,
            })
          : null;
      },
    },
    AttemptLimiterService,
    PasswordManagementService,
    PasswordService,
    PasswordTokenService,
    RefreshTokenService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: OwnershipGuard },
  ],
  exports: [AccessPolicyService, PasswordService, PasswordManagementService],
})
export class AuthModule {}
