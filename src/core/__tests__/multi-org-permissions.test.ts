import { afterEach, describe, expect, it } from "vitest";
import { createCore } from "../index";
import { DEFAULT_ORGANIZER } from "../seed";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupTest() {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({ prisma: db.prisma });
  await core.seedInitialData();

  const login = await core.authenticateOrganizer({
    email: DEFAULT_ORGANIZER.email,
    password: DEFAULT_ORGANIZER.passwordPlain,
  });
  if (!login.ok) {
    throw new Error("Falha ao autenticar Super-Admin inicial");
  }

  return { db, core, superAdmin: login.data };
}

afterEach(async () => {
  while (activeDbs.length > 0) {
    const db = activeDbs.pop();
    if (db) {
      await db.cleanup();
    }
  }
});

describe("Core — Multi-Organização e Permissões por Campanha", () => {
  it("restringe criação de organizações ao Super-Admin, isola organizações e permite delegação por campanha", async () => {
    const { core, superAdmin } = await setupTest();
    expect(superAdmin.isSuperAdmin).toBe(true);
    expect(superAdmin.organizations).toHaveLength(1);

    // 1. Super-Admin cria duas novas organizações (Org A e Org B)
    const orgAResult = await core.createOrganization(superAdmin.id, {
      name: "Igreja Batista Esperança",
      slug: "igreja-batista-esperanca",
      description: "Campanhas da Igreja Batista Esperança",
    });
    expect(orgAResult.ok).toBe(true);
    if (!orgAResult.ok) return;
    const orgA = orgAResult.data;

    const orgBResult = await core.createOrganization(superAdmin.id, {
      name: "Projeto Missões Sul",
      slug: "projeto-missoes-sul",
      description: "Ações missionárias no Sul",
    });
    expect(orgBResult.ok).toBe(true);
    if (!orgBResult.ok) return;
    const orgB = orgBResult.data;

    // 2. Cria Master da Org A, Viewer da Org A e Master da Org B
    const masterAResult = await core.createOrganizer(superAdmin.id, {
      name: "Pastor Carlos",
      email: "carlos@org-a.local",
      password: "senha123",
      organizationId: orgA.id,
      organizationRole: "ORG_MASTER",
    });
    expect(masterAResult.ok).toBe(true);
    if (!masterAResult.ok) return;
    const masterA = masterAResult.data;

    const viewerAResult = await core.createOrganizer(masterA.id, {
      name: "Líder Júlia",
      email: "julia@org-a.local",
      password: "senha123",
      organizationId: orgA.id,
      organizationRole: "ORG_VIEWER",
    });
    expect(viewerAResult.ok).toBe(true);
    if (!viewerAResult.ok) return;
    const viewerA = viewerAResult.data;

    const masterBResult = await core.createOrganizer(superAdmin.id, {
      name: "Missionário Pedro",
      email: "pedro@org-b.local",
      password: "senha123",
      organizationId: orgB.id,
      organizationRole: "ORG_MASTER",
    });
    expect(masterBResult.ok).toBe(true);
    if (!masterBResult.ok) return;
    const masterB = masterBResult.data;

    // 3. Apenas Super-Admin pode criar organizações
    const forbiddenOrg = await core.createOrganization(masterA.id, {
      name: "Org Não Autorizada",
      slug: "org-nao-autorizada",
    });
    expect(forbiddenOrg.ok).toBe(false);
    if (!forbiddenOrg.ok) {
      expect(forbiddenOrg.error.code).toBe("FORBIDDEN");
    }

    // 4. Master A cria duas campanhas na Org A; Master B cria uma na Org B
    const campA1Result = await core.createCampaign(masterA.id, {
      organizationId: orgA.id,
      title: "Acampamento Org A",
      slug: "acampamento-org-a",
      subtitle: "Subtítulo A1",
      description: "Descrição A1",
      prizeDescription: "Prêmio A1",
      drawRule: "Regra A1",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "org-a@pix.local",
      pixReceiverName: "Igreja Esperanca",
      pixReceiverCity: "CURITIBA",
      images: [],
    });
    expect(campA1Result.ok).toBe(true);
    if (!campA1Result.ok) return;
    const campA1 = campA1Result.data;

    const campA2Result = await core.createCampaign(masterA.id, {
      organizationId: orgA.id,
      title: "Reforma Org A",
      slug: "reforma-org-a",
      subtitle: "Subtítulo A2",
      description: "Descrição A2",
      prizeDescription: "Prêmio A2",
      drawRule: "Regra A2",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 2000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "reforma-a@pix.local",
      pixReceiverName: "Igreja Esperanca",
      pixReceiverCity: "CURITIBA",
      images: [],
    });
    expect(campA2Result.ok).toBe(true);
    if (!campA2Result.ok) return;
    const campA2 = campA2Result.data;

    const campB1Result = await core.createCampaign(masterB.id, {
      organizationId: orgB.id,
      title: "Missões Org B",
      slug: "missoes-org-b",
      subtitle: "Subtítulo B1",
      description: "Descrição B1",
      prizeDescription: "Prêmio B1",
      drawRule: "Regra B1",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1500,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "org-b@pix.local",
      pixReceiverName: "Missoes Sul",
      pixReceiverCity: "PORTO ALEGRE",
      images: [],
    });
    expect(campB1Result.ok).toBe(true);
    if (!campB1Result.ok) return;
    const campB1 = campB1Result.data;

    // 5. Isolamento entre organizações: Master B só vê campB1, não vê campA1 nem campA2
    const masterBCampaigns = await core.listOrganizerCampaigns(masterB.id);
    expect(masterBCampaigns.ok).toBe(true);
    if (masterBCampaigns.ok) {
      expect(masterBCampaigns.data.map((c) => c.slug)).toEqual(["missoes-org-b"]);
    }

    const masterBPeekA = await core.getOrganizerCampaignById(masterB.id, campA1.id);
    expect(masterBPeekA.ok).toBe(false);
    if (!masterBPeekA.ok) {
      expect(masterBPeekA.error.code).toBe("FORBIDDEN");
    }

    // 6. Viewer A vê todas as campanhas da Org A (canEdit = false), mas NÃO consegue editar
    const viewerACampaigns = await core.listOrganizerCampaigns(viewerA.id);
    expect(viewerACampaigns.ok).toBe(true);
    if (viewerACampaigns.ok) {
      expect(viewerACampaigns.data.map((c) => c.slug).sort()).toEqual([
        "acampamento-org-a",
        "reforma-org-a",
      ]);
      expect(viewerACampaigns.data.every((c) => c.canEdit === false)).toBe(true);
    }

    const blockedEdit = await core.updateCampaign(viewerA.id, campA1.id, {
      title: "Tentativa Indevida",
      slug: campA1.slug,
      subtitle: campA1.subtitle,
      description: campA1.description,
      prizeDescription: campA1.prizeDescription,
      drawRule: campA1.drawRule,
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "org-a@pix.local",
      pixReceiverName: "Igreja Esperanca",
      pixReceiverCity: "CURITIBA",
      images: [],
    });
    expect(blockedEdit.ok).toBe(false);
    if (!blockedEdit.ok) {
      expect(blockedEdit.error.code).toBe("FORBIDDEN");
    }

    // 7. Master A libera edição para Viewer A APENAS na campA1
    const granted = await core.upsertCampaignMember(masterA.id, campA1.id, {
      organizerId: viewerA.id,
      role: "EDITOR",
    });
    expect(granted.ok).toBe(true);

    // Agora Viewer A pode editar campA1, mas ainda NÃO pode editar campA2 nem deletar campA1
    const allowedEdit = await core.updateCampaign(viewerA.id, campA1.id, {
      title: "Acampamento Org A Atualizado",
      slug: campA1.slug,
      subtitle: campA1.subtitle,
      description: campA1.description,
      prizeDescription: campA1.prizeDescription,
      drawRule: campA1.drawRule,
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "org-a@pix.local",
      pixReceiverName: "Igreja Esperanca",
      pixReceiverCity: "CURITIBA",
      images: [],
    });
    expect(allowedEdit.ok).toBe(true);

    const blockedDeleteByEditor = await core.deleteCampaign(viewerA.id, campA1.id);
    expect(blockedDeleteByEditor.ok).toBe(false);
    if (!blockedDeleteByEditor.ok) {
      expect(blockedDeleteByEditor.error.code).toBe("FORBIDDEN");
    }

    // 8. Mesmo organizador vinculado a múltiplas organizações (Viewer A entra como Master na Org B)
    const multiOrgJoin = await core.upsertOrganizationMember(superAdmin.id, orgB.id, {
      organizerId: viewerA.id,
      role: "ORG_MASTER",
    });
    expect(multiOrgJoin.ok).toBe(true);

    const viewerAfterMultiOrg = await core.listOrganizerCampaigns(viewerA.id);
    expect(viewerAfterMultiOrg.ok).toBe(true);
    if (viewerAfterMultiOrg.ok) {
      const bySlug = new Map(viewerAfterMultiOrg.data.map((c) => [c.slug, c.canEdit]));
      expect(bySlug.get("acampamento-org-a")).toBe(true); // CampaignMember EDITOR
      expect(bySlug.get("reforma-org-a")).toBe(false); // ORG_VIEWER na Org A
      expect(bySlug.get("missoes-org-b")).toBe(true); // ORG_MASTER na Org B
    }

    // 9. Vitrine pública agrupa por organização e expõe página dedicada /org/[slug]
    const publicOrgs = await core.listPublicOrganizationsWithCampaigns();
    expect(publicOrgs.map((o) => o.slug)).toContain("igreja-batista-esperanca");
    expect(publicOrgs.map((o) => o.slug)).toContain("projeto-missoes-sul");

    const publicOrgA = await core.getPublicOrganizationBySlug("igreja-batista-esperanca");
    expect(publicOrgA).not.toBeNull();
    expect(publicOrgA?.campaigns).toHaveLength(2);

    // 10. Dashboard isola campanhas e pedidos por organização
    const orderB = await core.createOrder({
      campaignSlug: campB1.slug,
      numbers: [1, 2],
      participantName: "Apoiador Sul",
      participantWhatsapp: "(51) 99999-8888",
      paymentMethod: "PIX",
    });
    expect(orderB.ok).toBe(true);

    const dashboardMasterA = await core.getOrganizerDashboard(masterA.id);
    expect(dashboardMasterA.ok).toBe(true);
    if (dashboardMasterA.ok) {
      expect(dashboardMasterA.data.campaigns.map((c) => c.slug)).not.toContain("missoes-org-b");
      expect(dashboardMasterA.data.kpis.pendingReservedOrdersCount).toBe(0);
    }

    const dashboardMasterB = await core.getOrganizerDashboard(masterB.id);
    expect(dashboardMasterB.ok).toBe(true);
    if (dashboardMasterB.ok) {
      expect(dashboardMasterB.data.campaigns.map((c) => c.slug)).toEqual(["missoes-org-b"]);
      expect(dashboardMasterB.data.kpis.pendingReservedOrdersCount).toBe(1);
    }
  });
});
