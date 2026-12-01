import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

let templateDbPath: string | null = null;
let tempRootDir: string | null = null;

function toSqliteUrl(filePath: string): string {
  return `file:${filePath.replace(/\\/g, "/")}`;
}

function ensureTemplateDb(): string {
  if (templateDbPath && fs.existsSync(templateDbPath)) {
    return templateDbPath;
  }

  tempRootDir = fs.mkdtempSync(path.join(os.tmpdir(), "campanha-core-tests-"));
  const candidatePath = path.join(tempRootDir, "template.db");
  const prismaCli = path.resolve(process.cwd(), "node_modules", "prisma", "build", "index.js");

  execFileSync(process.execPath, [prismaCli, "db", "push", "--skip-generate", "--accept-data-loss"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: toSqliteUrl(candidatePath),
    },
    stdio: "pipe",
  });

  templateDbPath = candidatePath;
  return candidatePath;
}

export interface IsolatedTestDb {
  prisma: PrismaClient;
  cleanup: () => Promise<void>;
}

export async function createIsolatedTestDb(): Promise<IsolatedTestDb> {
  const template = ensureTemplateDb();
  const root = tempRootDir ?? path.dirname(template);
  const dbPath = path.join(root, `test-${randomUUID()}.db`);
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
