import { PrismaClient } from "@prisma/client";
import { createCore, type Core } from "@/core";

const globalForCore = globalThis as unknown as {
  __prisma?: PrismaClient;
  __core?: Core;
  __seedPromise?: Promise<void>;
};

function getPrismaClient(): PrismaClient {
  if (!globalForCore.__prisma) {
    globalForCore.__prisma = new PrismaClient();
  }
  return globalForCore.__prisma;
}

export function getCore(): Core {
  if (!globalForCore.__core) {
    globalForCore.__core = createCore({
      prisma: getPrismaClient(),
    });
  }
  return globalForCore.__core;
}

export async function getSeededCore(): Promise<Core> {
  const core = getCore();
  if (process.env.NODE_ENV !== "test") {
    if (!globalForCore.__seedPromise) {
      globalForCore.__seedPromise = core
        .seedInitialData()
        .then(() => undefined)
        .catch((error) => {
          globalForCore.__seedPromise = undefined;
          throw error;
        });
    }
    await globalForCore.__seedPromise;
  }
  return core;
}
