import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  createCore,
  createEvolutionWhatsappNotifier,
  createLocalPreviewMailer,
  createMercadoPagoPixGateway,
  createResendMailer,
  createSimulatedPixGateway,
  type Core,
  type CoreEnvironment,
} from "@/core";

const globalForCore = globalThis as unknown as {
  __prisma?: PrismaClient;
  __core?: Core;
  __seedPromise?: Promise<void>;
};

function resolveEnvironment(): CoreEnvironment {
  if (process.env.NODE_ENV === "production") {
    return "production";
  }
  if (process.env.NODE_ENV === "test") {
    return "test";
  }
  return "development";
}

function buildMailer(environment: CoreEnvironment) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (apiKey && from) {
    return createResendMailer({ apiKey, from });
  }
  if (environment === "production") {
    return undefined;
  }
  return createLocalPreviewMailer({
    outputDir: path.join(process.cwd(), "data", "email-previews"),
    logger: console,
  });
}

function buildWhatsappNotifier() {
  const baseUrl = process.env.EVOLUTION_API_URL?.trim();
  const apiKey = process.env.EVOLUTION_API_KEY?.trim();
  const instance = process.env.EVOLUTION_INSTANCE?.trim();
  if (!baseUrl || !apiKey || !instance) {
    return undefined;
  }
  const rawCooldown = process.env.EVOLUTION_COOLDOWN_MS?.trim();
  const parsedCooldown = rawCooldown ? Number(rawCooldown) : NaN;
  const cooldownMs =
    Number.isFinite(parsedCooldown) && parsedCooldown >= 0
      ? parsedCooldown
      : undefined;

  return createEvolutionWhatsappNotifier({
    baseUrl,
    apiKey,
    instance,
    cooldownMs,
  });
}

function buildPixGateway(environment: CoreEnvironment) {
  if (environment !== "production" && process.env.PIX_GATEWAY === "simulator") {
    return createSimulatedPixGateway();
  }
  return createMercadoPagoPixGateway({
    notificationUrlFor: (slug) => {
      const appUrl = process.env.APP_URL?.trim();
      return appUrl
        ? `${appUrl.replace(/\/$/, "")}/api/webhooks/pix/${encodeURIComponent(slug)}`
        : null;
    },
    orderReturnUrlFor: (publicCode) => {
      const appUrl = process.env.APP_URL?.trim();
      return appUrl
        ? `${appUrl.replace(/\/$/, "")}/pedidos/${encodeURIComponent(publicCode)}`
        : null;
    },
    fallbackPayerEmail:
      process.env.MERCADO_PAGO_FALLBACK_PAYER_EMAIL?.trim() ||
      "participante@sorteiae.com.br",
  });
}

function getPrismaClient(): PrismaClient {
  if (!globalForCore.__prisma) {
    globalForCore.__prisma = new PrismaClient();
  }
  return globalForCore.__prisma;
}

export function getCore(): Core {
  if (!globalForCore.__core) {
    const environment = resolveEnvironment();
    globalForCore.__core = createCore({
      prisma: getPrismaClient(),
      environment,
      mailer: buildMailer(environment),
      whatsappNotifier: buildWhatsappNotifier(),
      appUrl: process.env.APP_URL?.trim() || undefined,
      pixGateway: buildPixGateway(environment),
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
