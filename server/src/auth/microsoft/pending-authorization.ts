import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const PENDING_AUTHORIZATION_TTL_MS = 10 * 60 * 1000;

const pendingAuthorizationSchema = z.object({
  state: z.string().min(1),
  nonce: z.string().min(1),
  codeVerifier: z.string().min(1),
  expiresAt: z.number().int(),
});

export type PendingAuthorization = z.infer<typeof pendingAuthorizationSchema>;

export class PendingAuthorizationSealer {
  private readonly key: Buffer;

  constructor(secret: string) {
    this.key = createHmac('sha256', secret)
      .update('microsoft-pending-authorization')
      .digest();
  }

  seal(pending: Omit<PendingAuthorization, 'expiresAt'>, now = Date.now()) {
    const payload = Buffer.from(
      JSON.stringify({
        ...pending,
        expiresAt: now + PENDING_AUTHORIZATION_TTL_MS,
      }),
    ).toString('base64url');

    return `${payload}.${this.sign(payload)}`;
  }

  open(
    sealed: string | undefined,
    now = Date.now(),
  ): PendingAuthorization | null {
    const [payload, signature, ...rest] = (sealed ?? '').split('.');

    if (!payload || !signature || rest.length > 0) {
      return null;
    }

    const expected = Buffer.from(this.sign(payload));
    const received = Buffer.from(signature);

    if (
      expected.length !== received.length ||
      !timingSafeEqual(expected, received)
    ) {
      return null;
    }

    try {
      const parsed = pendingAuthorizationSchema.safeParse(
        JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')),
      );

      return parsed.success && parsed.data.expiresAt > now ? parsed.data : null;
    } catch {
      return null;
    }
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.key).update(payload).digest('base64url');
  }
}
