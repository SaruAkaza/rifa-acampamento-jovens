import type { Prisma, PrismaClient } from "@prisma/client";

type PrismaLikeClient = PrismaClient | Prisma.TransactionClient;

/**
 * Marca Reservas vencidas como EXPIRED e libera suas alocações de Números.
 */
export async function reconcileExpiredOrders(
  client: PrismaLikeClient,
  now: Date,
): Promise<number> {
  const expired = await client.order.updateMany({
    where: {
      status: "RESERVED",
      expiresAt: { lte: now },
    },
    data: {
      status: "EXPIRED",
      updatedAt: now,
    },
  });

  await client.numberAllocation.deleteMany({
    where: {
      order: {
        status: { in: ["EXPIRED", "CANCELLED"] },
      },
    },
  });

  return expired.count;
}
