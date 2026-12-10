import { afterEach, describe, expect, it, vi } from "vitest";
import { createCore, createEvolutionWhatsappNotifier } from "../index";
import { DEFAULT_ORGANIZER } from "../seed";
import type { CoreDependencies, WhatsappMessage, WhatsappNotifier } from "../types";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupTest(options?: Omit<CoreDependencies, "prisma">) {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({ prisma: db.prisma, ...options });
  await core.seedInitialData();

  const auth = await core.authenticateOrganizer({
    email: DEFAULT_ORGANIZER.email,
    password: DEFAULT_ORGANIZER.passwordPlain,
  });
  if (!auth.ok) {
    throw new Error("Falha ao autenticar Organizador padrão no teste.");
  }

  const campaigns = await core.listOrganizerCampaigns(auth.data.id);
  if (!campaigns.ok || campaigns.data.length === 0) {
    throw new Error("Falha ao listar Campanha padrão no teste.");
  }

  return {
    db,
    core,
    organizer: auth.data,
    campaign: campaigns.data[0],
  };
}

afterEach(async () => {
  while (activeDbs.length > 0) {
    const db = activeDbs.pop();
    if (db) {
      await db.cleanup();
    }
  }
});

describe("Evolution API & Confirmação Automática de WhatsApp", () => {
  it("envia POST para /message/sendText/{instance} com header apikey e payload esperado, e lança erro descritivo em respostas não-2xx", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const okFetch: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init });
      return new Response(JSON.stringify({ key: { id: "msg-1" } }), { status: 201 });
    };

    const notifier = createEvolutionWhatsappNotifier({
      baseUrl: "https://evo.exemplo.org///",
      apiKey: "segredo-evo",
      instance: "Igreja Jovem",
      fetchImpl: okFetch,
    });

    await notifier.send({
      to: "5511988887777",
      text: "Pagamento confirmado!",
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://evo.exemplo.org/message/sendText/Igreja%20Jovem");
    expect(calls[0].init?.method).toBe("POST");
    expect(calls[0].init?.headers).toEqual({
      "Content-Type": "application/json",
      apikey: "segredo-evo",
    });
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      number: "5511988887777",
      text: "Pagamento confirmado!",
    });

    const failingFetch: typeof fetch = async () =>
      new Response("Unauthorized", { status: 401 });
    const failingNotifier = createEvolutionWhatsappNotifier({
      baseUrl: "https://evo.exemplo.org",
      apiKey: "errada",
      instance: "igreja",
      fetchImpl: failingFetch,
    });

    await expect(
      failingNotifier.send({ to: "5511988887777", text: "Teste" }),
    ).rejects.toThrow(/Evolution API respondeu 401/);
  });

  it("serializa disparos simultâneos respeitando o cooldown configurado e continua a fila mesmo após erro em um envio", async () => {
    let fakeNow = 1_000;
    const sleepCalls: number[] = [];
    const dispatchedOrder: string[] = [];

    const notifier = createEvolutionWhatsappNotifier({
      baseUrl: "https://evo.exemplo.org",
      apiKey: "segredo-evo",
      instance: "sorteiae",
      cooldownMs: 20_000,
      nowImpl: () => fakeNow,
      sleepImpl: async (ms) => {
        sleepCalls.push(ms);
        fakeNow += ms;
      },
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body)) as { number: string; text: string };
        dispatchedOrder.push(body.number);
        if (body.number === "5511000000002") {
          return new Response("Temporary error", { status: 503 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 201 });
      },
    });

    const p1 = notifier.send({ to: "5511000000001", text: "Pedido 1" });
    const p2 = notifier.send({ to: "5511000000002", text: "Pedido 2" });
    const p3 = notifier.send({ to: "5511000000003", text: "Pedido 3" });

    const results = await Promise.allSettled([p1, p2, p3]);

    expect(results[0].status).toBe("fulfilled");
    expect(results[1].status).toBe("rejected");
    expect(results[2].status).toBe("fulfilled");
    expect(dispatchedOrder).toEqual([
      "5511000000001",
      "5511000000002",
      "5511000000003",
    ]);
    // 1º envio é imediato; 2º e 3º aguardam 20s cada
    expect(sleepCalls).toEqual([20_000, 20_000]);
  });

  it("envia confirmação automática no WhatsApp na primeira baixa, marca whatsappStatus=SENT e evita duplicidade na confirmação idempotente", async () => {
    const now = new Date("2026-10-01T14:30:00.000Z");
    const sentMessages: WhatsappMessage[] = [];
    const whatsappNotifier: WhatsappNotifier = {
      send: async (message) => {
        sentMessages.push(message);
      },
    };

    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
      whatsappNotifier,
      appUrl: "https://campanhas.igreja.org",
    });

    const orderA = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [10, 11],
      participantName: "Lucas Ferreira",
      participantWhatsapp: "11987654321",
      paymentMethod: "CASH",
    });
    expect(orderA.ok).toBe(true);
    if (!orderA.ok) return;

    const panelBefore = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelBefore.ok).toBe(true);
    if (!panelBefore.ok) return;
    const orderItem = panelBefore.data.orders[0];

    const confirmed = await core.confirmOrderPaymentManually(organizer.id, orderItem.id, {
      receiptBaseUrl: "https://app.igreja.org",
    });
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;

    expect(confirmed.data.status).toBe("PAID");
    expect(confirmed.data.whatsappStatus).toBe("SENT");
    expect(confirmed.data.whatsappSentAt).toBe("2026-10-01T14:30:00.000Z");

    expect(sentMessages).toHaveLength(1);
    expect(sentMessages[0].to).toBe("5511987654321");
    expect(sentMessages[0].text).toContain("Lucas Ferreira");
    expect(sentMessages[0].text).toContain(orderA.data.publicCode);
    expect(sentMessages[0].text).toContain("010, 011");
    expect(sentMessages[0].text).toContain(
      `https://app.igreja.org/pedidos/${orderA.data.publicCode}`,
    );

    // Segunda confirmação é idempotente: não dispara segunda mensagem
    const secondConfirm = await core.confirmOrderPaymentManually(organizer.id, orderItem.id);
    expect(secondConfirm.ok).toBe(true);
    expect(sentMessages).toHaveLength(1);

    // Também funciona fora do contexto HTTP (ex.: simulador/webhook) usando appUrl
    const orderB = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [12],
      participantName: "Ana Paula",
      participantWhatsapp: "21999998888",
      paymentMethod: "PIX",
    });
    expect(orderB.ok).toBe(true);
    if (!orderB.ok) return;

    const approved = await core.simulatePaymentApproval(orderB.data.publicCode);
    expect(approved.ok).toBe(true);
    expect(sentMessages).toHaveLength(2);
    expect(sentMessages[1].to).toBe("5521999998888");
    expect(sentMessages[1].text).toContain(
      `https://campanhas.igreja.org/pedidos/${orderB.data.publicCode}`,
    );
  });

  it("não falha a confirmação do pagamento se a Evolution API falhar e mantém whatsappStatus=PENDING para fallback manual; também permanece desativado sem whatsappNotifier", async () => {
    const loggerError = vi.fn();
    const { core: coreFailing, organizer: orgFailing, campaign: campFailing } =
      await setupTest({
        whatsappNotifier: {
          send: async () => {
            throw new Error("Evolution offline");
          },
        },
        logger: {
          info: vi.fn(),
          warn: vi.fn(),
          error: loggerError,
        },
      });

    const createdFail = await coreFailing.createOrder({
      campaignSlug: campFailing.slug,
      numbers: [5],
      participantName: "Pedro Gomes",
      participantWhatsapp: "11912345678",
      paymentMethod: "PIX",
    });
    expect(createdFail.ok).toBe(true);
    if (!createdFail.ok) return;

    const panelFail = await coreFailing.getOrganizerCampaignOrdersPanel(
      orgFailing.id,
      campFailing.id,
    );
    expect(panelFail.ok).toBe(true);
    if (!panelFail.ok) return;

    const confirmedFail = await coreFailing.confirmOrderPaymentManually(
      orgFailing.id,
      panelFail.data.orders[0].id,
    );
    expect(confirmedFail.ok).toBe(true);
    if (!confirmedFail.ok) return;
    expect(confirmedFail.data.status).toBe("PAID");
    expect(confirmedFail.data.whatsappStatus).toBe("PENDING");
    expect(confirmedFail.data.whatsappSentAt).toBeNull();
    expect(loggerError).toHaveBeenCalledTimes(1);

    // Sem whatsappNotifier configurado: comportamento padrão com whatsappStatus=PENDING
    const { core: coreDisabled, organizer: orgDisabled, campaign: campDisabled } =
      await setupTest();

    const createdDisabled = await coreDisabled.createOrder({
      campaignSlug: campDisabled.slug,
      numbers: [6],
      participantName: "Mariana Silva",
      participantWhatsapp: "11987650000",
      paymentMethod: "CASH",
    });
    expect(createdDisabled.ok).toBe(true);
    if (!createdDisabled.ok) return;

    const panelDisabled = await coreDisabled.getOrganizerCampaignOrdersPanel(
      orgDisabled.id,
      campDisabled.id,
    );
    expect(panelDisabled.ok).toBe(true);
    if (!panelDisabled.ok) return;

    const confirmedDisabled = await coreDisabled.confirmOrderPaymentManually(
      orgDisabled.id,
      panelDisabled.data.orders[0].id,
    );
    expect(confirmedDisabled.ok).toBe(true);
    if (!confirmedDisabled.ok) return;
    expect(confirmedDisabled.data.status).toBe("PAID");
    expect(confirmedDisabled.data.whatsappStatus).toBe("PENDING");
  });
});
