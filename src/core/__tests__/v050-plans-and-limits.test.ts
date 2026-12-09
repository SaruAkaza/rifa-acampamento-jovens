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

describe("Core v0.5.0 — Planos e Limites de Campanhas Ativas", () => {
  it("aplica limite de campanhas ativas por organização e impede que ORG_MASTER altere o próprio plano", async () => {
    const { core, superAdmin } = await setupTest();

    const orgRes = await core.createOrganization(superAdmin.id, {
      name: "Igreja Piloto",
      slug: "igreja-piloto",
      planName: "FREE",
      maxActiveCampaigns: 1,
    });
    expect(orgRes.ok).toBe(true);
    if (!orgRes.ok) return;
    const org = orgRes.data;
    expect(org.planName).toBe("FREE");
    expect(org.maxActiveCampaigns).toBe(1);

    const masterRes = await core.createOrganizer(superAdmin.id, {
      name: "Master Piloto",
      email: "master@piloto.local",
      password: "senha123",
      organizationId: org.id,
      organizationRole: "ORG_MASTER",
    });
    expect(masterRes.ok).toBe(true);
    if (!masterRes.ok) return;
    const master = masterRes.data;

    // 1ª campanha ativa: permitida
    const camp1 = await core.createCampaign(master.id, {
      organizationId: org.id,
      title: "Campanha 1",
      slug: "piloto-camp-1",
      subtitle: "Sub 1",
      description: "Desc 1",
      prizeDescription: "Prêmio 1",
      drawRule: "Regra 1",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "piloto@pix.local",
      pixReceiverName: "Igreja Piloto",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(camp1.ok).toBe(true);

    // 2ª campanha ativa: bloqueada pelo limite (1 ativa)
    const camp2Active = await core.createCampaign(master.id, {
      organizationId: org.id,
      title: "Campanha 2",
      slug: "piloto-camp-2",
      subtitle: "Sub 2",
      description: "Desc 2",
      prizeDescription: "Prêmio 2",
      drawRule: "Regra 2",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "piloto@pix.local",
      pixReceiverName: "Igreja Piloto",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(camp2Active.ok).toBe(false);
    if (!camp2Active.ok) {
      expect(camp2Active.error.code).toBe("ORGANIZATION_CAMPAIGN_LIMIT_REACHED");
    }

    // 2ª campanha como DRAFT: permitida
    const camp2Draft = await core.createCampaign(master.id, {
      organizationId: org.id,
      title: "Campanha 2",
      slug: "piloto-camp-2",
      subtitle: "Sub 2",
      description: "Desc 2",
      prizeDescription: "Prêmio 2",
      drawRule: "Regra 2",
      status: "DRAFT",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "piloto@pix.local",
      pixReceiverName: "Igreja Piloto",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(camp2Draft.ok).toBe(true);
    if (!camp2Draft.ok) return;

    // ORG_MASTER tenta aumentar o próprio limite -> ignorado (mantém FREE / 1)
    const masterUpdateOrg = await core.updateOrganization(master.id, org.id, {
      name: "Igreja Piloto",
      slug: "igreja-piloto",
      planName: "PRO",
      maxActiveCampaigns: 10,
    });
    expect(masterUpdateOrg.ok).toBe(true);
    if (masterUpdateOrg.ok) {
      expect(masterUpdateOrg.data.planName).toBe("FREE");
      expect(masterUpdateOrg.data.maxActiveCampaigns).toBe(1);
    }

    // Super-Admin faz upgrade para PRO (ilimitado) -> agora ativar camp2Draft funciona
    const upgrade = await core.updateOrganization(superAdmin.id, org.id, {
      name: "Igreja Piloto",
      slug: "igreja-piloto",
      planName: "PRO",
      maxActiveCampaigns: null,
    });
    expect(upgrade.ok).toBe(true);
    if (upgrade.ok) {
      expect(upgrade.data.planName).toBe("PRO");
      expect(upgrade.data.maxActiveCampaigns).toBeNull();
    }

    const activate2 = await core.updateCampaign(master.id, camp2Draft.data.id, {
      title: "Campanha 2",
      slug: "piloto-camp-2",
      subtitle: "Sub 2",
      description: "Desc 2",
      prizeDescription: "Prêmio 2",
      drawRule: "Regra 2",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "piloto@pix.local",
      pixReceiverName: "Igreja Piloto",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(activate2.ok).toBe(true);
  });
});
