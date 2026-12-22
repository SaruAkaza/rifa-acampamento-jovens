import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { inject } from "vitest";

function toSqliteUrl(filePath: string): string {
  return `file:${filePath.replace(/\\/g, "/")}`;
}

export interface IsolatedTestDb {
  prisma: PrismaClient;
  cleanup: () => Promise<void>;
}

export async function createIsolatedTestDb(): Promise<IsolatedTestDb> {
  const template = inject("templateDbPath");
  const dbPath = path.join(path.dirname(template), `test-${randomUUID()}.db`);
  fs.copyFileSync(template, dbPath);

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: toSqliteUrl(dbPath),
      },
    },
  });

  await prisma.$connect();

  return {
    prisma,
    cleanup: async () => {
      await prisma.$disconnect();
      for (const suffix of ["", "-journal", "-wal", "-shm"]) {
        try {
          fs.rmSync(`${dbPath}${suffix}`, { force: true });
        } catch {
          // Ignore Windows EBUSY handle release delays on temp files.
        }
      }
    },
  };
}
