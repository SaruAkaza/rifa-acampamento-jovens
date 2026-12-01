import { formatNumberLabel } from "./format";
import { seedInitialData as runSeedInitialData } from "./seed";
import type {
  CampaignCounters,
  CampaignStatus,
  Core,
  CoreError,
  CoreDependencies,
  CoreResult,
  NumberStatus,
  PreviewSelectionInput,
  PublicCampaignDetail,
  PublicCampaignNumber,
  PublicCampaignSummary,
  QuickPickInput,
  QuickPickResult,
  SelectedNumberItem,
  SelectionSummary,
} from "./types";

function fail<T>(error: CoreError): CoreResult<T> {
  return { ok: false, error };
}

function toCampaignStatus(rawStatus: string): CampaignStatus {
  if (rawStatus === "ACTIVE" || rawStatus === "CLOSED") {
    return rawStatus;
  }
  return "DRAFT";
}

function normalizeUniqueNumbers(numbers: number[]): number[] {
  return Array.from(new Set(numbers)).sort((a, b) => a - b);
}

function validateSelectionNumbers(
  numbers: number[],
  totalNumbers: number,
  maxNumbersPerOrder: number,
): CoreError | null {
  const hasInvalid = numbers.some(
    (value) => !Number.isInteger(value) || value < 1 || value > totalNumbers,
  );
  if (hasInvalid) {
    return {
      code: "INVALID_NUMBERS",
      message: `Informe Números inteiros entre 1 e ${totalNumbers}.`,
    };
  }

  if (numbers.length > maxNumbersPerOrder) {
    return {
      code: "ORDER_LIMIT_EXCEEDED",
      message: `O limite máximo é de ${maxNumbersPerOrder} Números por Pedido.`,
    };
  }

  return null;
}

function buildSelectionItems(
  numbers: number[],
  totalNumbers: number,
): SelectedNumberItem[] {
  return numbers.map((number) => ({
    number,
    label: formatNumberLabel(number, totalNumbers),
  }));
}

function pickRandomDistinct(
  pool: number[],
  quantity: number,
  random: () => number,
): number[] {
  const candidates = [...pool];
  const picked: number[] = [];

  for (let index = 0; index < quantity; index += 1) {
    const remaining = candidates.length - index;
    const rawOffset = Math.floor(random() * remaining);
    const offset = Math.max(0, Math.min(remaining - 1, rawOffset));
    const chosenIndex = index + offset;
    const chosen = candidates[chosenIndex];
    candidates[chosenIndex] = candidates[index];
    candidates[index] = chosen;
    picked.push(chosen);
  }

  return picked.sort((a, b) => a - b);
}

function buildCounters(
  totalNumbers: number,
  allocations: Array<{ order: { status: string } }>,
): CampaignCounters {
  let reserved = 0;
  let paid = 0;

  for (const allocation of allocations) {
    if (allocation.order.status === "RESERVED") {
      reserved += 1;
    } else if (allocation.order.status === "PAID") {
      paid += 1;
    }
  }

  return {
    total: totalNumbers,
    available: Math.max(0, totalNumbers - reserved - paid),
    reserved,
    paid,
  };
}

export function createCore(deps: CoreDependencies): Core {
  const { prisma } = deps;
  const random = deps.random ?? Math.random;

  async function findActiveCampaignForSelection(slug: string) {
    const campaign = await prisma.campaign.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        status: true,
        totalNumbers: true,
        unitPriceCents: true,
        maxNumbersPerOrder: true,
      },
    });

    if (!campaign) {
      return fail<never>({
        code: "CAMPAIGN_NOT_FOUND",
        message: "Campanha não encontrada.",
      });
    }

    if (campaign.status !== "ACTIVE") {
      return fail<never>({
        code: "CAMPAIGN_NOT_ACTIVE",
        message: "Esta Campanha não está aberta para novas seleções.",
      });
    }

    return { ok: true as const, data: campaign };
  }

  return {
    async seedInitialData() {
      return runSeedInitialData(prisma);
    },

    async listActiveCampaigns(): Promise<PublicCampaignSummary[]> {
      const campaigns = await prisma.campaign.findMany({
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
        include: {
          images: {
            orderBy: { sortOrder: "asc" },
            take: 1,
          },
          allocations: {
            where: {
              order: {
                status: { in: ["RESERVED", "PAID"] },
              },
            },
            select: {
              order: {
                select: { status: true },
              },
            },
          },
        },
      });

      return campaigns.map((campaign) => ({
        id: campaign.id,
        slug: campaign.slug,
        title: campaign.title,
        subtitle: campaign.subtitle,
        status: toCampaignStatus(campaign.status),
        totalNumbers: campaign.totalNumbers,
        unitPriceCents: campaign.unitPriceCents,
        maxNumbersPerOrder: campaign.maxNumbersPerOrder,
        coverImage: campaign.images[0]
          ? {
              id: campaign.images[0].id,
              url: campaign.images[0].url,
              alt: campaign.images[0].alt,
              sortOrder: campaign.images[0].sortOrder,
            }
          : null,
        counters: buildCounters(campaign.totalNumbers, campaign.allocations),
      }));
    },

    async getPublicCampaignBySlug(slug: string): Promise<PublicCampaignDetail | null> {
      const campaign = await prisma.campaign.findUnique({
        where: { slug },
        include: {
          images: {
            orderBy: { sortOrder: "asc" },
          },
          allocations: {
            where: {
              order: {
                status: { in: ["RESERVED", "PAID"] },
              },
            },
            select: {
              number: true,
              order: {
                select: {
                  status: true,
                  participantName: true,
                },
              },
            },
          },
        },
      });

      if (!campaign || campaign.status === "DRAFT") {
        return null;
      }

      const occupiedByNumber = new Map<
        number,
        { status: NumberStatus; participantName: string }
      >();

      for (const allocation of campaign.allocations) {
        const status: NumberStatus =
          allocation.order.status === "PAID" ? "PAID" : "RESERVED";
        occupiedByNumber.set(allocation.number, {
          status,
          participantName: allocation.order.participantName,
        });
      }

      const numbers: PublicCampaignNumber[] = [];
      for (let value = 1; value <= campaign.totalNumbers; value += 1) {
        const occupied = occupiedByNumber.get(value);
        numbers.push({
          number: value,
          label: formatNumberLabel(value, campaign.totalNumbers),
          status: occupied ? occupied.status : "AVAILABLE",
          participantName: occupied ? occupied.participantName : null,
        });
      }

      return {
        id: campaign.id,
        slug: campaign.slug,
        title: campaign.title,
        subtitle: campaign.subtitle,
        description: campaign.description,
        prizeDescription: campaign.prizeDescription,
        drawRule: campaign.drawRule,
        status: toCampaignStatus(campaign.status),
        totalNumbers: campaign.totalNumbers,
        unitPriceCents: campaign.unitPriceCents,
        maxNumbersPerOrder: campaign.maxNumbersPerOrder,
        reservationExpirationMinutes: campaign.reservationExpirationMinutes,
        images: campaign.images.map((img) => ({
          id: img.id,
          url: img.url,
          alt: img.alt,
          sortOrder: img.sortOrder,
        })),
        counters: buildCounters(campaign.totalNumbers, campaign.allocations),
        numbers,
      };
    },

    async previewSelection(
      input: PreviewSelectionInput,
    ): Promise<CoreResult<SelectionSummary>> {
      const campaignResult = await findActiveCampaignForSelection(input.campaignSlug);
      if (!campaignResult.ok) {
        return campaignResult;
      }
      const campaign = campaignResult.data;

      const uniqueNumbers = normalizeUniqueNumbers(input.selectedNumbers);

      const validationError = validateSelectionNumbers(
        uniqueNumbers,
        campaign.totalNumbers,
        campaign.maxNumbersPerOrder,
      );
      if (validationError) {
        return fail(validationError);
      }

      if (uniqueNumbers.length > 0) {
        const occupied = await prisma.numberAllocation.findMany({
          where: {
            campaignId: campaign.id,
            number: { in: uniqueNumbers },
            order: {
              status: { in: ["RESERVED", "PAID"] },
            },
          },
          select: { number: true },
          orderBy: { number: "asc" },
        });

        if (occupied.length > 0) {
          return fail({
            code: "NUMBERS_UNAVAILABLE",
            message: "Alguns Números selecionados já estão reservados ou pagos.",
            unavailableNumbers: occupied.map((item) => item.number),
          });
        }
      }

      return {
        ok: true,
        data: {
          campaignId: campaign.id,
          campaignSlug: campaign.slug,
          unitPriceCents: campaign.unitPriceCents,
          maxNumbersPerOrder: campaign.maxNumbersPerOrder,
          quantity: uniqueNumbers.length,
          totalCents: uniqueNumbers.length * campaign.unitPriceCents,
          selectedNumbers: buildSelectionItems(uniqueNumbers, campaign.totalNumbers),
        },
      };
    },

    async quickPickNumbers(
      input: QuickPickInput,
    ): Promise<CoreResult<QuickPickResult>> {
      if (!Number.isInteger(input.quantity) || input.quantity < 1) {
        return fail({
          code: "INVALID_QUANTITY",
          message: "Informe uma quantidade inteira maior que zero.",
        });
      }

      const campaignResult = await findActiveCampaignForSelection(input.campaignSlug);
      if (!campaignResult.ok) {
        return campaignResult;
      }
      const campaign = campaignResult.data;

      const alreadySelected = normalizeUniqueNumbers(
        input.alreadySelectedNumbers ?? [],
      );
      const selectionError = validateSelectionNumbers(
        alreadySelected,
        campaign.totalNumbers,
        campaign.maxNumbersPerOrder,
      );
      if (selectionError) {
        return fail(selectionError);
      }

      if (alreadySelected.length + input.quantity > campaign.maxNumbersPerOrder) {
        return fail({
          code: "ORDER_LIMIT_EXCEEDED",
          message: `O limite máximo é de ${campaign.maxNumbersPerOrder} Números por Pedido.`,
        });
      }

      const occupied = await prisma.numberAllocation.findMany({
        where: {
          campaignId: campaign.id,
          order: {
            status: { in: ["RESERVED", "PAID"] },
          },
        },
        select: { number: true },
        orderBy: { number: "asc" },
      });

      const occupiedSet = new Set(occupied.map((item) => item.number));
      const unavailableSelected = alreadySelected.filter((value) =>
        occupiedSet.has(value),
      );
      if (unavailableSelected.length > 0) {
        return fail({
          code: "NUMBERS_UNAVAILABLE",
          message:
            "Alguns Números da sua seleção atual acabaram de ser reservados ou pagos.",
          unavailableNumbers: unavailableSelected,
        });
      }

      const excludedSet = new Set([...occupiedSet, ...alreadySelected]);
      const availablePool: number[] = [];
      for (let value = 1; value <= campaign.totalNumbers; value += 1) {
        if (!excludedSet.has(value)) {
          availablePool.push(value);
        }
      }

      if (availablePool.length < input.quantity) {
        return fail({
          code: "INSUFFICIENT_AVAILABLE_NUMBERS",
          message: `Restam apenas ${availablePool.length} Números disponíveis para seleção.`,
        });
      }

      const pickedNumbersRaw = pickRandomDistinct(
        availablePool,
        input.quantity,
        random,
      );
      const mergedSelected = normalizeUniqueNumbers([
        ...alreadySelected,
        ...pickedNumbersRaw,
      ]);

      return {
        ok: true,
        data: {
          campaignId: campaign.id,
          campaignSlug: campaign.slug,
          unitPriceCents: campaign.unitPriceCents,
          maxNumbersPerOrder: campaign.maxNumbersPerOrder,
          quantity: mergedSelected.length,
          totalCents: mergedSelected.length * campaign.unitPriceCents,
          pickedNumbers: buildSelectionItems(pickedNumbersRaw, campaign.totalNumbers),
          selectedNumbers: buildSelectionItems(mergedSelected, campaign.totalNumbers),
        },
      };
    },
  };
}
