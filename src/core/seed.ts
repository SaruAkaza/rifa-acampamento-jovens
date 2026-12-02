import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "./password";
import type { SeedResult } from "./types";

export const DEFAULT_ORGANIZER = {
  name: "Coordenação de Jovens",
  email: "organizador@igreja.local",
  passwordPlain: "acampamento2026",
} as const;

export const DEFAULT_CAMPAIGN = {
  slug: "acampamento-de-jovens",
  title: "Acampamento de Jovens",
  subtitle: "Ação entre amigos para viabilizar o Acampamento de Jovens da Igreja",
  description:
    "Toda a arrecadação desta Campanha será destinada integralmente às inscrições, alimentação e transporte dos jovens para o nosso Acampamento anual. Escolha seus Números, participe e abençoe vidas.",
  prizeDescription:
    "Cesta Especial de Cafés & Eletrônico Portátil (ou valor equivalente destinado em comum acordo no encerramento).",
  drawRule:
    "O sorteio será realizado no culto de domingo seguinte ao preenchimento ou na data prevista do encontro, utilizando os 3 últimos dígitos do 1º prêmio da Loteria Federal (ou apuração pública auditável entre os Números pagos).",
  status: "ACTIVE",
  totalNumbers: 500,
  unitPriceCents: 2000,
  maxNumbersPerOrder: 50,
  reservationExpirationMinutes: 30,
  pixMode: "STATIC",
  acceptsCash: true,
  pixKey: "acampamento@igreja.local",
  pixReceiverName: "Igreja Comunidade Jovem",
  pixReceiverCity: "SAO PAULO",
  images: [
    {
      url: "/images/campanhas/acampamento-capa.svg",
      alt: "Paisagem do Acampamento de Jovens ao amanhecer entre montanhas e barracas",
      sortOrder: 0,
    },
    {
      url: "/images/campanhas/acampamento-premio.svg",
      alt: "Ilustração do prêmio especial da Campanha Acampamento de Jovens",
      sortOrder: 1,
    },
    {
      url: "/images/campanhas/acampamento-comunidade.svg",
      alt: "Jovens reunidos ao redor da fogueira no encontro da igreja",
      sortOrder: 2,
    },
  ],
} as const;

/**
 * Popula o banco com o Organizador padrão e a Campanha inicial de forma idempotente.
 */
export async function seedInitialData(prisma: PrismaClient): Promise<SeedResult> {
  const organizerName =
    process.env.INITIAL_ORGANIZER_NAME?.trim() || DEFAULT_ORGANIZER.name;
  const organizerEmail = (
    process.env.INITIAL_ORGANIZER_EMAIL?.trim() || DEFAULT_ORGANIZER.email
  ).toLowerCase();
  const organizerPassword =
    process.env.INITIAL_ORGANIZER_PASSWORD?.trim() || DEFAULT_ORGANIZER.passwordPlain;

  const existingOrganizer = await prisma.organizer.findUnique({
    where: { email: organizerEmail },
  });

  let organizerCreated = false;
  if (!existingOrganizer) {
    await prisma.organizer.create({
      data: {
        name: organizerName,
        email: organizerEmail,
        passwordHash: hashPassword(organizerPassword),
      },
    });
    organizerCreated = true;
  }

  let campaignCreated = false;
  if (organizerCreated) {
    const campaignCount = await prisma.campaign.count();
    if (campaignCount === 0) {
      await prisma.campaign.create({
        data: {
          slug: DEFAULT_CAMPAIGN.slug,
          title: DEFAULT_CAMPAIGN.title,
          subtitle: DEFAULT_CAMPAIGN.subtitle,
          description: DEFAULT_CAMPAIGN.description,
          prizeDescription: DEFAULT_CAMPAIGN.prizeDescription,
          drawRule: DEFAULT_CAMPAIGN.drawRule,
          status: DEFAULT_CAMPAIGN.status,
          totalNumbers: DEFAULT_CAMPAIGN.totalNumbers,
          unitPriceCents: DEFAULT_CAMPAIGN.unitPriceCents,
          maxNumbersPerOrder: DEFAULT_CAMPAIGN.maxNumbersPerOrder,
          reservationExpirationMinutes: DEFAULT_CAMPAIGN.reservationExpirationMinutes,
          pixMode: DEFAULT_CAMPAIGN.pixMode,
          acceptsCash: DEFAULT_CAMPAIGN.acceptsCash,
          pixKey: DEFAULT_CAMPAIGN.pixKey,
          pixReceiverName: DEFAULT_CAMPAIGN.pixReceiverName,
          pixReceiverCity: DEFAULT_CAMPAIGN.pixReceiverCity,
          images: {
            create: DEFAULT_CAMPAIGN.images.map((image) => ({
              url: image.url,
              alt: image.alt,
              sortOrder: image.sortOrder,
            })),
          },
        },
      });
      campaignCreated = true;
    }
  }

  return {
    organizerCreated,
    campaignCreated,
    organizerEmail,
    campaignSlug: DEFAULT_CAMPAIGN.slug,
  };
}
