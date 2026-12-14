import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { MicrosoftIdentity } from './microsoft-oidc.client.js';

@Injectable()
export class MicrosoftAccountService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveUserId(identity: MicrosoftIdentity): Promise<string | null> {
    const linked = await this.prisma.user.findUnique({
      where: { microsoftId: identity.oid },
      select: { id: true, deletedAt: true },
    });

    if (linked) {
      return linked.deletedAt ? null : linked.id;
    }

    if (!identity.email) {
      return null;
    }

    const account = await this.prisma.user.findFirst({
      where: { email: identity.email, deletedAt: null, microsoftId: null },
      select: { id: true },
    });

    if (!account) {
      return null;
    }

    try {
      const { count } = await this.prisma.user.updateMany({
        where: { id: account.id, microsoftId: null },
        data: { microsoftId: identity.oid },
      });

      return count === 1 ? account.id : null;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null;
      }
      throw error;
    }
  }
}
