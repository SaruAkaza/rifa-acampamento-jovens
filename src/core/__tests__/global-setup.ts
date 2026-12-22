import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    templateDbPath: string;
  }
}

/** Cria o banco modelo uma única vez; cada teste trabalha em uma cópia isolada. */
export default function setup({ provide }: Pick<TestProject, "provide">) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "campanha-core-tests-"));
  const templateDbPath = path.join(root, "template.db");
  const prismaCli = path.resolve(process.cwd(), "node_modules", "prisma", "build", "index.js");

  execFileSync(process.execPath, [prismaCli, "db", "push", "--skip-generate", "--accept-data-loss"], {
    env: { ...process.env, DATABASE_URL: `file:${templateDbPath.replace(/\\/g, "/")}` },
    stdio: "pipe",
  });
  provide("templateDbPath", templateDbPath);

  return () => {
    try {
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // No Windows, o arquivo pode continuar aberto por alguns instantes.
    }
  };
}
