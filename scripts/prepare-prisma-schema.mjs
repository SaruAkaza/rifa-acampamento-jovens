import fs from "node:fs";
import path from "node:path";

const schemaPath = path.resolve(process.cwd(), "prisma", "schema.prisma");
const databaseUrl = (process.env.DATABASE_URL ?? "").trim().toLowerCase();
const forcePostgres = process.argv.includes("--postgres");
const usePostgres =
  forcePostgres ||
  databaseUrl.startsWith("postgres://") ||
  databaseUrl.startsWith("postgresql://");

if (!usePostgres) {
  console.log("[prisma] mantendo provider sqlite");
  process.exit(0);
}

const current = fs.readFileSync(schemaPath, "utf8");
const updated = current.replace(
  /provider\s*=\s*"sqlite"/,
  'provider = "postgresql"',
);

if (updated === current) {
  if (/provider\s*=\s*"postgresql"/.test(current)) {
    console.log("[prisma] provider já configurado para postgresql");
    process.exit(0);
  }
  console.error("[prisma] não foi possível localizar provider sqlite em prisma/schema.prisma");
  process.exit(1);
}

fs.writeFileSync(schemaPath, updated, "utf8");
console.log("[prisma] provider configurado para postgresql");
