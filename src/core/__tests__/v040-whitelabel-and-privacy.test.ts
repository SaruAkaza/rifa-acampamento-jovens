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
    throw new Error("Falha ao autenticar Super-Admin");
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

describe("Core v0.4.0 — White-Label por Organização e Privacidade do Super-Admin", () => {
  it("oculta o Super-Admin de ORG_MASTER e ORG_VIEWER em listOrganizers, listOrganizations e listCampaignMembers", async () => {
    const { core, superAdmin } = await setupTest();

    const orgs = await core.listOrganizations(superAdmin.id);
    expect(orgs.ok).toBe(true);
    if (!orgs.ok) return;
    const defaultOrg = orgs.data[0];

    // Super-Admin vê a si mesmo na organização
    expect(defaultOrg.members.some((m) => m.isSuperAdmin)).toBe(true);

    // Cria um ORG_MASTER e um ORG_VIEWER na mesma organização
    const masterRes = await core.createOrganizer(superAdmin.id, {
      name: "Master Local",
      email: "master@igreja.local",
      password: "senha123",
      organizationId: defaultOrg.id,
      organizationRole: "ORG_MASTER",
    });
    expect(masterRes.ok).toBe(true);
    if (!masterRes.ok) return;
    const master = masterRes.data;

    const viewerRes = await core.createOrganizer(master.id, {
      name: "Viewer Local",
      email: "viewer@igreja.local",
      password: "senha123",
      organizationId: defaultOrg.id,
      organizationRole: "ORG_VIEWER",
    });
    expect(viewerRes.ok).toBe(true);
    if (!viewerRes.ok) return;
    const viewer = viewerRes.data;

    // Para o ORG_MASTER, o Super-Admin NÃO aparece em listOrganizers nem em listOrganizations
    const masterTeam = await core.listOrganizers(master.id);
    expect(masterTeam.ok).toBe(true);
    if (masterTeam.ok) {
      expect(masterTeam.data.some((o) => o.isSuperAdmin)).toBe(false);
      expect(masterTeam.data.map((o) => o.email).sort()).toEqual([
        "master@igreja.local",
        "viewer@igreja.local",
      ]);
    }

    const masterOrgs = await core.listOrganizations(master.id);
    expect(masterOrgs.ok).toBe(true);
    if (masterOrgs.ok) {
      expect(masterOrgs.data[0].members.some((m) => m.isSuperAdmin)).toBe(false);
      expect(masterOrgs.data[0].membersCount).toBe(2);
    }

    // Mesmo se o Super-Admin for adicionado como CampaignMember, fica oculto para o ORG_MASTER
    const campaigns = await core.listOrganizerCampaigns(master.id);
    expect(campaigns.ok).toBe(true);
    if (!campaigns.ok) return;
    const campaignId = campaigns.data[0].id;

    await core.upsertCampaignMember(superAdmin.id, campaignId, {
      organizerId: superAdmin.id,
      role: "EDITOR",
    });
    await core.upsertCampaignMember(master.id, campaignId, {
      organizerId: viewer.id,
      role: "EDITOR",
    });

    const masterCampMembers = await core.listCampaignMembers(master.id, campaignId);
    expect(masterCampMembers.ok).toBe(true);
    if (masterCampMembers.ok) {
      expect(masterCampMembers.data.map((m) => m.email)).toEqual(["viewer@igreja.local"]);
    }
  });

  it("permite ao ORG_MASTER personalizar logoUrl e primaryColor (validando hex) e bloqueia ORG_VIEWER", async () => {
    const { core, superAdmin } = await setupTest();

    const orgRes = await core.createOrganization(superAdmin.id, {
      name: "Projeto Esperança",
      slug: "projeto-esperanca",
      primaryColor: "#1d4ed8",
      logoUrl: "https://cdn.igreja.local/logo.png",
    });
    expect(orgRes.ok).toBe(true);
    if (!orgRes.ok) return;
    expect(orgRes.data.primaryColor).toBe("#1D4ED8");

    const masterRes = await core.createOrganizer(superAdmin.id, {
      name: "Coord Esperança",
      email: "coord@esperanca.local",
      password: "senha123",
      organizationId: orgRes.data.id,
      organizationRole: "ORG_MASTER",
    });
    expect(masterRes.ok).toBe(true);
    if (!masterRes.ok) return;

    const viewerRes = await core.createOrganizer(masterRes.data.id, {
      name: "Apoio Esperança",
      email: "apoio@esperanca.local",
      password: "senha123",
      organizationId: orgRes.data.id,
      organizationRole: "ORG_VIEWER",
    });
    expect(viewerRes.ok).toBe(true);
    if (!viewerRes.ok) return;

    // Cor inválida é rejeitada
    const invalidColor = await core.updateOrganization(masterRes.data.id, orgRes.data.id, {
      name: "Projeto Esperança",
      slug: "projeto-esperanca",
      primaryColor: "azul",
    });
    expect(invalidColor.ok).toBe(false);
    if (!invalidColor.ok) {
      expect(invalidColor.error.code).toBe("INVALID_ORGANIZATION_DATA");
    }

    // ORG_VIEWER não pode editar
    const forbiddenUpdate = await core.updateOrganization(viewerRes.data.id, orgRes.data.id, {
      name: "Projeto Esperança",
      slug: "projeto-esperanca",
      primaryColor: "#7C3AED",
    });
    expect(forbiddenUpdate.ok).toBe(false);
    if (!forbiddenUpdate.ok) {
      expect(forbiddenUpdate.error.code).toBe("FORBIDDEN");
    }

    // ORG_MASTER atualiza marca com sucesso
    const updated = await core.updateOrganization(masterRes.data.id, orgRes.data.id, {
      name: "Projeto Esperança Renovado",
      slug: "projeto-esperanca",
      description: "Nova descrição",
      logoUrl: "https://cdn.igreja.local/nova-logo.png",
      primaryColor: "#7c3aed",
    });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.data.name).toBe("Projeto Esperança Renovado");
      expect(updated.data.primaryColor).toBe("#7C3AED");
      expect(updated.data.logoUrl).toBe("https://cdn.igreja.local/nova-logo.png");
    }
  });
});
