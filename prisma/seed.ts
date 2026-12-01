import { PrismaClient } from "@prisma/client";
import { createCore } from "../src/core";

async function main() {
  const prisma = new PrismaClient();
  try {
    const core = createCore({ prisma });
    const result = await core.seedInitialData();
    console.log(
      `[seed] Organizador (${result.organizerEmail}): ${result.organizerCreated ? "criado" : "já existente"}`,
    );
    console.log(
      `[seed] Campanha (${result.campaignSlug}): ${result.campaignCreated ? "criada" : "já existente"}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("[seed] Falha ao executar carga inicial:", error);
  process.exit(1);
});
