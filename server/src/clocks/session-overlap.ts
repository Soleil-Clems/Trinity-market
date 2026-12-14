import type { Prisma } from '../generated/prisma/client.js';

type Db = Pick<Prisma.TransactionClient, 'workSession'>;

export async function overlapsAnotherSession(
  db: Db,
  userId: string,
  span: { clockIn: Date; clockOut: Date | null },
  excludedIds: string[],
): Promise<boolean> {
  const overlapping = await db.workSession.findFirst({
    where: {
      userId,
      id: { notIn: excludedIds },
      ...(span.clockOut ? { clockIn: { lt: span.clockOut } } : {}),
      OR: [{ clockOut: null }, { clockOut: { gt: span.clockIn } }],
    },
    select: { id: true },
  });

  return overlapping !== null;
}
