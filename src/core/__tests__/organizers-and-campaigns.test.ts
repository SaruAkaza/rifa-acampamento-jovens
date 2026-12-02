import { afterEach, describe, expect, it } from "vitest";
import { createCore } from "../index";
import { verifyPassword } from "../password";
import { DEFAULT_ORGANIZER } from "../seed";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupCoreTest(options?: { clock?: () => Date }) {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({ prisma: db.prisma, clock: options?.clock });
  return { db, core };
}

afterEach(async () => {
  while (activeDbs.length > 0) {
    const db = activeDbs.pop();
    if (db) {
      await db.cleanup();
    }
  }
});

describe("Core — Autenticação de Organizador, Equipe e Multi-Campanhas", () => {
  it("autentica Organizador por e-mail (case-insensitive) e senha, recusando credenciais inválidas e nunca expondo hash", async () => {
    const { core } = await setupCoreTest();
    await core.seedInitialData();

    expect(verifyPassword("senha-errada", "formato-invalido")).toBe(false);

    const badPass = await core.authenticateOrganizer({
      email: DEFAULT_ORGANIZER.email,
      password: "senha-incorreta",
    });
    expect(badPass.ok).toBe(false);
    if (!badPass.ok) {
      expect(badPass.error.code).toBe("INVALID_CREDENTIALS");
    }

    const unknownEmail = await core.authenticateOrganizer({
      email: "desconhecido@igreja.local",
      password: DEFAULT_ORGANIZER.passwordPlain,
    });
    expect(unknownEmail.ok).toBe(false);
    if (!unknownEmail.ok) {
      expect(unknownEmail.error.code).toBe("INVALID_CREDENTIALS");
    }

    const valid = await core.authenticateOrganizer({
      email: `  ${DEFAULT_ORGANIZER.email.toUpperCase()} `,
      password: DEFAULT_ORGANIZER.passwordPlain,
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.email).toBe(DEFAULT_ORGANIZER.email);
      expect(valid.data.name).toBe(DEFAULT_ORGANIZER.name);
      expect("passwordHash" in valid.data).toBe(false);

      const loaded = await core.getOrganizerById(valid.data.id);
      expect(loaded).toEqual(valid.data);
    }

    expect(await core.getOrganizerById("id-inexistente")).toBeNull();
  });

  it("bloqueia operações sem Organizador autenticado e permite listar e cadastrar novos Organizadores com e-mail único", async () => {
    const { core } = await setupCoreTest();
    await core.seedInitialData();

    const unauthList = await core.listOrganizers("");
    expect(unauthList.ok).toBe(false);
    if (!unauthList.ok) {
      expect(unauthList.error.code).toBe("UNAUTHORIZED");
    }

    const unauthCreate = await core.createOrganizer("organizador-inexistente", {
      name: "Maria Clara",
      email: "maria@igreja.local",
      password: "segredo123",
    });
    expect(unauthCreate.ok).toBe(false);
    if (!unauthCreate.ok) {
      expect(unauthCreate.error.code).toBe("UNAUTHORIZED");
    }

    const login = await core.authenticateOrganizer({
      email: DEFAULT_ORGANIZER.email,
      password: DEFAULT_ORGANIZER.passwordPlain,
    });
    expect(login.ok).toBe(true);
    if (!login.ok) {
      return;
    }

    const duplicate = await core.createOrganizer(login.data.id, {
      name: "Outro Nome",
      email: DEFAULT_ORGANIZER.email.toUpperCase(),
      password: "segredo123",
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.error.code).toBe("ORGANIZER_EMAIL_EXISTS");
    }

    const shortPass = await core.createOrganizer(login.data.id, {
      name: "Lucas Silva",
      email: "lucas@igreja.local",
      password: "123",
    });
    expect(shortPass.ok).toBe(false);
    if (!shortPass.ok) {
      expect(shortPass.error.code).toBe("INVALID_PASSWORD");
    }

    const created = await core.createOrganizer(login.data.id, {
      name: "  Maria Clara  ",
      email: "Maria@Igreja.Local",
      password: "novaSenha2026",
    });
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.data.name).toBe("Maria Clara");
      expect(created.data.email).toBe("maria@igreja.local");
      expect("passwordHash" in created.data).toBe(false);
    }

    const newLogin = await core.authenticateOrganizer({
      email: "maria@igreja.local",
      password: "novaSenha2026",
    });
    expect(newLogin.ok).toBe(true);

    const team = await core.listOrganizers(login.data.id);
    expect(team.ok).toBe(true);
    if (team.ok) {
      expect(team.data).toHaveLength(2);
      expect(team.data.map((item) => item.email)).toEqual([
        DEFAULT_ORGANIZER.email,
        "maria@igreja.local",
      ]);
    }
  });

  it("cria e edita múltiplas Campanhas com imagens locais/URLs, Modo de Pix e bloqueia exposição pública de credenciais", async () => {
    const { core } = await setupCoreTest();
    await core.seedInitialData();

    const login = await core.authenticateOrganizer({
      email: DEFAULT_ORGANIZER.email,
      password: DEFAULT_ORGANIZER.passwordPlain,
    });
    expect(login.ok).toBe(true);
    if (!login.ok) {
      return;
    }
    const actorId = login.data.id;

    const unauthList = await core.listOrganizerCampaigns("nao-existe");
    expect(unauthList.ok).toBe(false);
    if (!unauthList.ok) {
      expect(unauthList.error.code).toBe("UNAUTHORIZED");
    }

    const unauthGet = await core.getOrganizerCampaignById("nao-existe", "qualquer");
    expect(unauthGet.ok).toBe(false);
    if (!unauthGet.ok) {
      expect(unauthGet.error.code).toBe("UNAUTHORIZED");
    }

    const unauthUpdate = await core.updateCampaign("nao-existe", "qualquer", {
      title: "Retiro de Casais",
      slug: "retiro-de-casais",
      subtitle: "Subtítulo",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "DRAFT",
      totalNumbers: 100,
      unitPriceCents: 2500,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      images: [],
    });
    expect(unauthUpdate.ok).toBe(false);
    if (!unauthUpdate.ok) {
      expect(unauthUpdate.error.code).toBe("UNAUTHORIZED");
    }

    const unauthCreate = await core.createCampaign("nao-existe", {
      title: "Retiro de Casais",
      slug: "retiro-de-casais",
      subtitle: "Subtítulo",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "DRAFT",
      totalNumbers: 100,
      unitPriceCents: 2500,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      images: [],
    });
    expect(unauthCreate.ok).toBe(false);
    if (!unauthCreate.ok) {
      expect(unauthCreate.error.code).toBe("UNAUTHORIZED");
    }

    const invalidImg = await core.createCampaign(actorId, {
      title: "Retiro de Casais",
      slug: "retiro-de-casais",
      subtitle: "Subtítulo",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "DRAFT",
      totalNumbers: 100,
      unitPriceCents: 2500,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      images: [{ url: "javascript:alert(1)", alt: "XSS" }],
    });
    expect(invalidImg.ok).toBe(false);
    if (!invalidImg.ok) {
      expect(invalidImg.error.code).toBe("INVALID_CAMPAIGN_IMAGE");
    }

    const activeMissingPix = await core.createCampaign(actorId, {
      title: "Retiro de Casais",
      slug: "retiro-de-casais",
      subtitle: "Subtítulo",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "ACTIVE",
      totalNumbers: 100,
      unitPriceCents: 2500,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "AUTOMATIC",
      acceptsCash: false,
      automaticPixProvider: "MERCADO_PAGO",
      automaticPixAccessToken: "",
      images: [],
    });
    expect(activeMissingPix.ok).toBe(false);
    if (!activeMissingPix.ok) {
      expect(activeMissingPix.error.code).toBe("INVALID_PIX_CONFIG");
    }

    const createdAuto = await core.createCampaign(actorId, {
      title: "Reforma do Templo",
      slug: "reforma-do-templo",
      subtitle: "Campanha para pintura e acústica",
      description: "Campanha em modo rascunho com Pix Automático",
      prizeDescription: "Bicicleta Aro 29",
      drawRule: "Loteria Federal",
      status: "DRAFT",
      totalNumbers: 200,
      unitPriceCents: 3000,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 45,
      pixMode: "AUTOMATIC",
      acceptsCash: false,
      automaticPixProvider: "MERCADO_PAGO",
      automaticPixAccessToken: "APP_USR-SECRET-TOKEN-123",
      automaticPixWebhookSecret: "WEBHOOK-SECRET-999",
      images: [
        { url: "/api/uploads/foto-1.png", alt: "Foto local" },
        { url: "https://cdn.igreja.org/premio.jpg", alt: "Foto externa" },
      ],
    });
    expect(createdAuto.ok).toBe(true);
    if (!createdAuto.ok) {
      return;
    }

    expect(createdAuto.data.hasAutomaticPixAccessToken).toBe(true);
    expect(createdAuto.data.hasAutomaticPixWebhookSecret).toBe(true);
    expect("automaticPixAccessToken" in createdAuto.data).toBe(false);
    expect("automaticPixWebhookSecret" in createdAuto.data).toBe(false);
    expect(createdAuto.data.images).toHaveLength(2);
    expect(createdAuto.data.images[0].url).toBe("/api/uploads/foto-1.png");

    // Campanha DRAFT não aparece na vitrine pública
    expect(await core.getPublicCampaignBySlug("reforma-do-templo")).toBeNull();
    expect((await core.listActiveCampaigns()).map((c) => c.slug)).toEqual([
      "acampamento-de-jovens",
    ]);

    // Ativa a Campanha sem reenviar o token (deve preservar o token existente) e remove segredo do webhook
    const activated = await core.updateCampaign(actorId, createdAuto.data.id, {
      title: "Reforma do Templo",
      slug: "reforma-do-templo",
      subtitle: "Campanha para pintura e acústica",
      description: "Campanha agora ativa",
      prizeDescription: "Bicicleta Aro 29",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 200,
      unitPriceCents: 3000,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 45,
      pixMode: "AUTOMATIC",
      acceptsCash: false,
      automaticPixProvider: "MERCADO_PAGO",
      clearAutomaticPixWebhookSecret: true,
      images: [{ url: "/api/uploads/foto-1.png", alt: "Foto local atualizada" }],
    });
    expect(activated.ok).toBe(true);
    if (activated.ok) {
      expect(activated.data.status).toBe("ACTIVE");
      expect(activated.data.hasAutomaticPixAccessToken).toBe(true);
      expect(activated.data.hasAutomaticPixWebhookSecret).toBe(false);
      expect(activated.data.images).toHaveLength(1);
    }

    // Alterna para Pix Estático: deve limpar credenciais anteriores do Pix Automático
    const switchedToStatic = await core.updateCampaign(actorId, createdAuto.data.id, {
      title: "Reforma do Templo",
      slug: "reforma-do-templo",
      subtitle: "Campanha para pintura e acústica",
      description: "Campanha agora ativa em Pix Estático",
      prizeDescription: "Bicicleta Aro 29",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 200,
      unitPriceCents: 3000,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 45,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "reforma@igreja.local",
      pixReceiverName: "Igreja Local",
      pixReceiverCity: "SAO PAULO",
      images: [{ url: "/api/uploads/foto-1.png", alt: "Foto local atualizada" }],
    });
    expect(switchedToStatic.ok).toBe(true);
    if (switchedToStatic.ok) {
      expect(switchedToStatic.data.pixMode).toBe("STATIC");
      expect(switchedToStatic.data.hasAutomaticPixAccessToken).toBe(false);
      expect(switchedToStatic.data.hasAutomaticPixWebhookSecret).toBe(false);
    }

    // Vitrine pública agora exibe a nova Campanha, sem vazar credenciais
    const publicDetail = await core.getPublicCampaignBySlug("reforma-do-templo");
    expect(publicDetail).not.toBeNull();
    if (publicDetail) {
      expect(publicDetail.pixMode).toBe("STATIC");
      expect(publicDetail.acceptsCash).toBe(true);
      expect(publicDetail.images[0].url).toBe("/api/uploads/foto-1.png");
      expect("pixKey" in publicDetail).toBe(false);
      expect("automaticPixAccessToken" in publicDetail).toBe(false);
      expect("automaticPixWebhookSecret" in publicDetail).toBe(false);
    }

    // Slug duplicado bloqueado
    const duplicateSlug = await core.createCampaign(actorId, {
      title: "Duplicada",
      slug: "acampamento-de-jovens",
      subtitle: "Sub",
      description: "Desc",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "DRAFT",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      images: [],
    });
    expect(duplicateSlug.ok).toBe(false);
    if (!duplicateSlug.ok) {
      expect(duplicateSlug.error.code).toBe("CAMPAIGN_SLUG_EXISTS");
    }

    // Painel do Organizador lista todas as Campanhas (inclusive DRAFT/CLOSED)
    const organizerList = await core.listOrganizerCampaigns(actorId);
    expect(organizerList.ok).toBe(true);
    if (organizerList.ok) {
      expect(organizerList.data.map((c) => c.slug)).toContain("reforma-do-templo");
      expect(organizerList.data.map((c) => c.slug)).toContain("acampamento-de-jovens");
    }
  });

  it("bloqueia redução da quantidade total de Números quando há Números reservados ou pagos acima do novo limite, mas libera após expiração", async () => {
    let now = new Date("2026-12-01T12:00:00.000Z");
    const { core, db } = await setupCoreTest({ clock: () => now });
    await core.seedInitialData();

    const login = await core.authenticateOrganizer({
      email: DEFAULT_ORGANIZER.email,
      password: DEFAULT_ORGANIZER.passwordPlain,
    });
    expect(login.ok).toBe(true);
    if (!login.ok) {
      return;
    }
    const actorId = login.data.id;

    const created = await core.createCampaign(actorId, {
      title: "Campanha Missões",
      slug: "campanha-missoes",
      subtitle: "Missões urbanas",
      description: "Descrição missões",
      prizeDescription: "Kit Churrasco",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 120,
      unitPriceCents: 1500,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "missoes@igreja.local",
      pixReceiverName: "Igreja Local",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    // Reserva o Número 095
    const order = await core.createOrder({
      campaignSlug: "campanha-missoes",
      numbers: [95],
      participantName: "João Pedro",
      participantWhatsapp: "(11) 99999-1234",
      paymentMethod: "PIX",
    });
    expect(order.ok).toBe(true);

    // Tentar reduzir totalNumbers para 90 deve falhar
    const blockedReduction = await core.updateCampaign(actorId, created.data.id, {
      title: "Campanha Missões",
      slug: "campanha-missoes",
      subtitle: "Missões urbanas",
      description: "Descrição missões",
      prizeDescription: "Kit Churrasco",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 90,
      unitPriceCents: 1500,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "missoes@igreja.local",
      pixReceiverName: "Igreja Local",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(blockedReduction.ok).toBe(false);
    if (!blockedReduction.ok) {
      expect(blockedReduction.error.code).toBe("INVALID_TOTAL_NUMBERS_REDUCTION");
      expect(blockedReduction.error.message).toContain("095");
    }

    // Reduzir para 95 (igual ao maior ocupado) é permitido
    const equalReduction = await core.updateCampaign(actorId, created.data.id, {
      title: "Campanha Missões",
      slug: "campanha-missoes",
      subtitle: "Missões urbanas",
      description: "Descrição missões",
      prizeDescription: "Kit Churrasco",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 95,
      unitPriceCents: 1500,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "missoes@igreja.local",
      pixReceiverName: "Igreja Local",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(equalReduction.ok).toBe(true);

    // Avança o relógio além dos 30 minutos de expiração; agora a redução para 80 deve funcionar
    now = new Date("2026-12-01T12:31:00.000Z");
    const afterExpiration = await core.updateCampaign(actorId, created.data.id, {
      title: "Campanha Missões",
      slug: "campanha-missoes",
      subtitle: "Missões urbanas",
      description: "Descrição missões",
      prizeDescription: "Kit Churrasco",
      drawRule: "Loteria Federal",
      status: "CLOSED",
      totalNumbers: 80,
      unitPriceCents: 1500,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "missoes@igreja.local",
      pixReceiverName: "Igreja Local",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(afterExpiration.ok).toBe(true);
    if (afterExpiration.ok) {
      expect(afterExpiration.data.totalNumbers).toBe(80);
      expect(afterExpiration.data.status).toBe("CLOSED");
    }

    // Se houver um Número com status PAID (ex.: 075), não pode reduzir abaixo de 75 mesmo após tempo avançar
    await db.prisma.order.create({
      data: {
        publicCode: "PEDPAID1",
        campaignId: created.data.id,
        participantName: "Ana Paula",
        participantWhatsapp: "11988887777",
        paymentMethod: "PIX",
        totalCents: 1500,
        status: "PAID",
        requestedNumbersJson: "[75]",
        expiresAt: now,
        paidAt: now,
        allocations: {
          create: [{ campaignId: created.data.id, number: 75 }],
        },
      },
    });

    const blockedByPaid = await core.updateCampaign(actorId, created.data.id, {
      title: "Campanha Missões",
      slug: "campanha-missoes",
      subtitle: "Missões urbanas",
      description: "Descrição missões",
      prizeDescription: "Kit Churrasco",
      drawRule: "Loteria Federal",
      status: "CLOSED",
      totalNumbers: 70,
      unitPriceCents: 1500,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "missoes@igreja.local",
      pixReceiverName: "Igreja Local",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(blockedByPaid.ok).toBe(false);
    if (!blockedByPaid.ok) {
      expect(blockedByPaid.error.code).toBe("INVALID_TOTAL_NUMBERS_REDUCTION");
      expect(blockedByPaid.error.message).toContain("75");
    }
  });

  it("permite ao Organizador autenticado alterar a própria senha validando a senha atual e invalidando a anterior", async () => {
    const { core } = await setupCoreTest();
    await core.seedInitialData();

    const unauth = await core.changeOrganizerPassword("nao-existe", {
      currentPassword: DEFAULT_ORGANIZER.passwordPlain,
      newPassword: "novaSenha2026",
    });
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) {
      expect(unauth.error.code).toBe("UNAUTHORIZED");
    }

    const login = await core.authenticateOrganizer({
      email: DEFAULT_ORGANIZER.email,
      password: DEFAULT_ORGANIZER.passwordPlain,
    });
    expect(login.ok).toBe(true);
    if (!login.ok) return;

    const wrongCurrent = await core.changeOrganizerPassword(login.data.id, {
      currentPassword: "senha-errada",
      newPassword: "novaSenha2026",
    });
    expect(wrongCurrent.ok).toBe(false);
    if (!wrongCurrent.ok) {
      expect(wrongCurrent.error.code).toBe("INVALID_CREDENTIALS");
    }

    const shortNew = await core.changeOrganizerPassword(login.data.id, {
      currentPassword: DEFAULT_ORGANIZER.passwordPlain,
      newPassword: "123",
    });
    expect(shortNew.ok).toBe(false);
    if (!shortNew.ok) {
      expect(shortNew.error.code).toBe("INVALID_PASSWORD");
    }

    const changed = await core.changeOrganizerPassword(login.data.id, {
      currentPassword: DEFAULT_ORGANIZER.passwordPlain,
      newPassword: "novaSenhaForte2026",
    });
    expect(changed).toEqual({ ok: true, data: { changed: true } });

    const oldLogin = await core.authenticateOrganizer({
      email: DEFAULT_ORGANIZER.email,
      password: DEFAULT_ORGANIZER.passwordPlain,
    });
    expect(oldLogin.ok).toBe(false);

    const newLogin = await core.authenticateOrganizer({
      email: DEFAULT_ORGANIZER.email,
      password: "novaSenhaForte2026",
    });
    expect(newLogin.ok).toBe(true);
  });

  it("exclui Campanha em cascata e garante que seedInitialData não recria a Campanha demonstrativa após exclusão", async () => {
    const { core, db } = await setupCoreTest();
    const firstSeed = await core.seedInitialData();
    expect(firstSeed.organizerCreated).toBe(true);
    expect(firstSeed.campaignCreated).toBe(true);

    const login = await core.authenticateOrganizer({
      email: DEFAULT_ORGANIZER.email,
      password: DEFAULT_ORGANIZER.passwordPlain,
    });
    expect(login.ok).toBe(true);
    if (!login.ok) return;
    const actorId = login.data.id;

    const campaigns = await core.listOrganizerCampaigns(actorId);
    expect(campaigns.ok).toBe(true);
    if (!campaigns.ok) return;
    const defaultCampaign = campaigns.data[0];

    const createdOrder = await core.createOrder({
      campaignSlug: defaultCampaign.slug,
      numbers: [1, 2],
      participantName: "Participante Teste",
      participantWhatsapp: "11995554433",
      paymentMethod: "PIX",
    });
    expect(createdOrder.ok).toBe(true);

    const unauth = await core.deleteCampaign("nao-existe", defaultCampaign.id);
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) {
      expect(unauth.error.code).toBe("UNAUTHORIZED");
    }

    const notFound = await core.deleteCampaign(actorId, "campanha-inexistente");
    expect(notFound.ok).toBe(false);
    if (!notFound.ok) {
      expect(notFound.error.code).toBe("CAMPAIGN_NOT_FOUND");
    }

    const deleted = await core.deleteCampaign(actorId, defaultCampaign.id);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.data).toEqual({
      deletedCampaignId: defaultCampaign.id,
      slug: "acampamento-de-jovens",
      title: "Acampamento de Jovens",
      deletedOrdersCount: 1,
    });

    expect(await db.prisma.campaign.count()).toBe(0);
    expect(await db.prisma.campaignImage.count()).toBe(0);
    expect(await db.prisma.order.count()).toBe(0);
    expect(await db.prisma.numberAllocation.count()).toBe(0);

    // Chamar seedInitialData novamente após inicialização NÃO recria a Campanha excluída
    const secondSeed = await core.seedInitialData();
    expect(secondSeed.organizerCreated).toBe(false);
    expect(secondSeed.campaignCreated).toBe(false);
    expect(await db.prisma.campaign.count()).toBe(0);
  });
});
