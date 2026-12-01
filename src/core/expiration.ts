import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * Marca Reservas vencidas como EXPIRED e libera suas alocações dentro de uma transação ativa.
 */
export async function reconcileExpiredOrdersInTx(
  tx: Prisma.TransactionClient,
  now: Date,
): Promise<number> {
  const expired = await tx.order.updateMany({
    where: {
      status: "RESERVED",
      expiresAt: { lte: now },
    },
    data: {
      status: "EXPIRED",
      updatedAt: now,
    },
  });

  await tx.numberAllocation.deleteMany({
    where: {
      order: {
        status: { in: ["EXPIRED", "CANCELLED"] },
      },
    },
  });

  return expired.count;
}

/**
 * Executa a expiração de Reservas vencidas e liberação de Números em transação atômica.
 */
export async function reconcileExpiredOrdersAtomically(
  prisma: PrismaClient,
  now: Date,
): Promise<number> {
  const [expired] = await prisma.$transaction([
    prisma.order.updateMany({
      where: {
        status: "RESERVED",
        expiresAt: { lte: now },
      },
      data: {
        status: "EXPIRED",
        updatedAt: now,
      },
    }),
    prisma.numberAllocation.deleteMany({
      where: {
        order: {
          status: { in: ["EXPIRED", "CANCELLED"] },
        },
      },
    }),
  ]);

  return expired.count;
}
