import { Prisma, type PrismaClient } from "@prisma/client";
import {
  reconcileExpiredOrdersAtomically,
  reconcileExpiredOrdersInTx,
} from "./expiration";
import { formatNumberLabel } from "./format";
import { buildStaticPixBrCode } from "./pix-brcode";
import { generatePixQrCodeDataUrl } from "./qrcode";
import { seedInitialData as runSeedInitialData } from "./seed";
import type {
  CampaignCounters,
  CampaignStatus,
  Core,
  CoreDependencies,
  CoreError,
  CoreResult,
  CreateOrderInput,
  ExpireReservationsResult,
  NumberStatus,
  OrderStatus,
  PaymentMethod,
  PixMode,
  PreviewSelectionInput,
  PublicCampaignDetail,
  PublicCampaignNumber,
  PublicCampaignSummary,
  PublicOrderDetail,
  QuickPickInput,
  QuickPickResult,
  SelectedNumberItem,
  SelectionSummary,
} from "./types";
import { validateOrderParticipantInput } from "./validation";

const PUBLIC_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PUBLIC_CODE_SUFFIX_LENGTH = 6;
const MAX_TRANSACTION_ATTEMPTS = 5;

const PUBLIC_ORDER_INCLUDE = {
  campaign: {
    select: {
      slug: true,
      title: true,
      subtitle: true,
      pixMode: true,
      totalNumbers: true,
      unitPriceCents: true,
    },
  },
  allocations: {
    select: { number: true },
    orderBy: { number: "asc" },
  },
} as const;

class RetryOrderTransactionError extends Error {}

function fail<T>(error: CoreError): CoreResult<T> {
  return { ok: false, error };
}

function toCampaignStatus(rawStatus: string): CampaignStatus {
  if (rawStatus === "ACTIVE" || rawStatus === "CLOSED") {
    return rawStatus;
  }
  return "DRAFT";
}

function toPixMode(rawPixMode: string): PixMode {
  return rawPixMode === "AUTOMATIC" ? "AUTOMATIC" : "STATIC";
}

function toPaymentMethod(rawMethod: string): PaymentMethod {
  return rawMethod === "CASH" ? "CASH" : "PIX";
}

function toOrderStatus(rawStatus: string): OrderStatus {
  if (rawStatus === "PAID" || rawStatus === "EXPIRED" || rawStatus === "CANCELLED") {
    return rawStatus;
  }
  return "RESERVED";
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

function generatePublicCodeCandidate(random: () => number, attempt: number): string {
  let suffix = "";
  for (let pos = 0; pos < PUBLIC_CODE_SUFFIX_LENGTH; pos += 1) {
    const rawIndex = Math.floor(random() * PUBLIC_CODE_ALPHABET.length);
    const baseIndex = Math.max(0, Math.min(PUBLIC_CODE_ALPHABET.length - 1, rawIndex));
    const shiftedIndex =
      attempt === 0
        ? baseIndex
        : (baseIndex + attempt + pos) % PUBLIC_CODE_ALPHABET.length;
    suffix += PUBLIC_CODE_ALPHABET[shiftedIndex];
  }
  return `PED${suffix}`;
}

function parseRequestedNumbers(
  requestedNumbersJson: string,
  allocations: Array<{ number: number }>,
): number[] {
  try {
    const parsed = JSON.parse(requestedNumbersJson) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed.filter((item): item is number => Number.isInteger(item));
      if (valid.length > 0) {
        return normalizeUniqueNumbers(valid);
      }
    }
  } catch {
    // Fallback to active allocations when JSON is absent or malformed.
  }

  return normalizeUniqueNumbers(allocations.map((allocation) => allocation.number));
}

function isRetryableConcurrencyError(error: unknown): boolean {
  if (error instanceof RetryOrderTransactionError) {
    return true;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
    return true;
  }
  if (error instanceof Error && /SQLITE_BUSY|database is locked/i.test(error.message)) {
    return true;
  }
  return false;
}

function isUniqueConstraintViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return true;
  }
  if (error instanceof Error && /UNIQUE constraint failed/i.test(error.message)) {
    return true;
  }
  return false;
}

function formatPublicOrder(order: {
  publicCode: string;
  participantName: string;
  paymentMethod: string;
  totalCents: number;
  status: string;
  requestedNumbersJson: string;
  pixCopyPaste: string | null;
  pixQrCodeDataUrl: string | null;
  expiresAt: Date;
  paidAt: Date | null;
  createdAt: Date;
  campaign: {
    slug: string;
    title: string;
    subtitle: string;
    pixMode: string;
    totalNumbers: number;
    unitPriceCents: number;
  };
  allocations: Array<{ number: number }>;
}): PublicOrderDetail {
  const status = toOrderStatus(order.status);
  const paymentMethod = toPaymentMethod(order.paymentMethod);
  const numbers = parseRequestedNumbers(order.requestedNumbersJson, order.allocations);
  const showPixInstructions = status === "RESERVED" && paymentMethod === "PIX";

  return {
    publicCode: order.publicCode,
    campaignSlug: order.campaign.slug,
    campaignTitle: order.campaign.title,
    campaignSubtitle: order.campaign.subtitle,
    participantName: order.participantName,
    paymentMethod,
    pixMode: toPixMode(order.campaign.pixMode),
    status,
    unitPriceCents: order.campaign.unitPriceCents,
    quantity: numbers.length,
    totalCents: order.totalCents,
    numbers: buildSelectionItems(numbers, order.campaign.totalNumbers),
    createdAt: order.createdAt.toISOString(),
    expiresAt: order.expiresAt.toISOString(),
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    pixCopyPaste: showPixInstructions ? order.pixCopyPaste : null,
    pixQrCodeDataUrl: showPixInstructions ? order.pixQrCodeDataUrl : null,
  };
}

function buildUnavailableNumbersError(
  unavailableNumbers: number[],
  totalNumbers: number,
): CoreError {
  const labels = unavailableNumbers
    .map((number) => formatNumberLabel(number, totalNumbers))
    .join(", ");
  const message =
    unavailableNumbers.length === 1
      ? `O Número ${labels} acabou de ser reservado ou pago por outro Participante.`
      : `Os Números ${labels} acabaram de ser reservados ou pagos por outro Participante.`;

  return {
    code: "NUMBERS_UNAVAILABLE",
    message,
    unavailableNumbers,
  };
}

async function findUnavailableNumbers(
  client: PrismaClient | Prisma.TransactionClient,
  campaignId: string,
  numbers: number[],
): Promise<number[]> {
  const occupied = await client.numberAllocation.findMany({
    where: {
      campaignId,
      number: { in: numbers },
      order: {
        status: { in: ["RESERVED", "PAID"] },
      },
    },
    select: { number: true },
    orderBy: { number: "asc" },
  });
  return occupied.map((item) => item.number);
}

export function createCore(deps: CoreDependencies): Core {
  const { prisma } = deps;
  const random = deps.random ?? Math.random;
  const clock = deps.clock ?? (() => new Date());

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

  async function findActiveCampaignForOrder(slug: string) {
    const campaign = await prisma.campaign.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        title: true,
        subtitle: true,
        status: true,
        totalNumbers: true,
        unitPriceCents: true,
        maxNumbersPerOrder: true,
        reservationExpirationMinutes: true,
        pixMode: true,
        acceptsCash: true,
        pixKey: true,
        pixReceiverName: true,
        pixReceiverCity: true,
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

    async expireOverdueReservations(): Promise<ExpireReservationsResult> {
      const expiredCount = await reconcileExpiredOrdersAtomically(prisma, clock());
      return { expiredCount };
    },

    async listActiveCampaigns(): Promise<PublicCampaignSummary[]> {
      await reconcileExpiredOrdersAtomically(prisma, clock());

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
      await reconcileExpiredOrdersAtomically(prisma, clock());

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
        pixMode: toPixMode(campaign.pixMode),
        acceptsCash: campaign.acceptsCash,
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
      await reconcileExpiredOrdersAtomically(prisma, clock());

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

      await reconcileExpiredOrdersAtomically(prisma, clock());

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

    async createOrder(
      input: CreateOrderInput,
    ): Promise<CoreResult<PublicOrderDetail>> {
      const participantResult = validateOrderParticipantInput({
        participantName: input.participantName,
        participantWhatsapp: input.participantWhatsapp,
        participantEmail: input.participantEmail,
        paymentMethod: input.paymentMethod,
      });
      if (!participantResult.ok) {
        return fail(participantResult.error);
      }
      const participant = participantResult.data;

      if (!Array.isArray(input.numbers) || input.numbers.length === 0) {
        return fail({
          code: "INVALID_NUMBERS",
          message: "Selecione ao menos 1 Número para finalizar o Pedido.",
        });
      }

      const campaignResult = await findActiveCampaignForOrder(input.campaignSlug);
      if (!campaignResult.ok) {
        return campaignResult;
      }
      const campaign = campaignResult.data;

      const uniqueNumbers = normalizeUniqueNumbers(input.numbers);
      const numbersError = validateSelectionNumbers(
        uniqueNumbers,
        campaign.totalNumbers,
        campaign.maxNumbersPerOrder,
      );
      if (numbersError) {
        return fail(numbersError);
      }

      if (participant.paymentMethod === "CASH" && !campaign.acceptsCash) {
        return fail({
          code: "PAYMENT_METHOD_NOT_AVAILABLE",
          message: "Esta Campanha não aceita pagamento em Dinheiro.",
        });
      }

      const pixMode = toPixMode(campaign.pixMode);
      const pixKey = campaign.pixKey?.trim() ?? "";
      const pixReceiverName = campaign.pixReceiverName?.trim() ?? "";
      const pixReceiverCity = campaign.pixReceiverCity?.trim() ?? "";

      if (
        participant.paymentMethod === "PIX" &&
        (pixMode !== "STATIC" || !pixKey || !pixReceiverName || !pixReceiverCity)
      ) {
        return fail({
          code: "PIX_NOT_CONFIGURED",
          message: "O pagamento via Pix Estático ainda não está configurado nesta Campanha.",
        });
      }

      const totalCents = uniqueNumbers.length * campaign.unitPriceCents;
      const requestedNumbersJson = JSON.stringify(uniqueNumbers);

      for (let attempt = 0; attempt < MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
        const now = clock();
        const expiresAt = new Date(
          now.getTime() + campaign.reservationExpirationMinutes * 60_000,
        );
        const publicCode = generatePublicCodeCandidate(random, attempt);

        let pixCopyPaste: string | null = null;
        let pixQrCodeDataUrl: string | null = null;
        if (participant.paymentMethod === "PIX") {
          pixCopyPaste = buildStaticPixBrCode({
            pixKey,
            receiverName: pixReceiverName,
            receiverCity: pixReceiverCity,
            amountCents: totalCents,
            txid: publicCode,
          });
          pixQrCodeDataUrl = await generatePixQrCodeDataUrl(pixCopyPaste);
        }

        try {
          const txResult = await prisma.$transaction(async (tx) => {
            // Reconcile first inside the transaction so expired holds are freed
            // and SQLite acquires the write lock up front before reading availability.
            await reconcileExpiredOrdersInTx(tx, now);

            const currentCampaign = await tx.campaign.findUnique({
              where: { id: campaign.id },
              select: { status: true },
            });
            if (!currentCampaign || currentCampaign.status !== "ACTIVE") {
              return fail<PublicOrderDetail>({
                code: "CAMPAIGN_NOT_ACTIVE",
                message: "Esta Campanha não está aberta para novas seleções.",
              });
            }

            const occupiedNumbers = await findUnavailableNumbers(
              tx,
              campaign.id,
              uniqueNumbers,
            );
            if (occupiedNumbers.length > 0) {
              return fail<PublicOrderDetail>(
                buildUnavailableNumbersError(occupiedNumbers, campaign.totalNumbers),
              );
            }

            const existingCode = await tx.order.findUnique({
              where: { publicCode },
              select: { id: true },
            });
            if (existingCode) {
              throw new RetryOrderTransactionError("publicCode collision");
            }

            const createdOrder = await tx.order.create({
              data: {
                publicCode,
                campaignId: campaign.id,
                participantName: participant.participantName,
                participantWhatsapp: participant.participantWhatsapp,
                participantEmail: participant.participantEmail,
                paymentMethod: participant.paymentMethod,
                totalCents,
                status: "RESERVED",
                requestedNumbersJson,
                pixCopyPaste,
                pixQrCodeDataUrl,
                expiresAt,
                createdAt: now,
                updatedAt: now,
                allocations: {
                  create: uniqueNumbers.map((number) => ({
                    campaignId: campaign.id,
                    number,
                    createdAt: now,
                  })),
                },
              },
              include: PUBLIC_ORDER_INCLUDE,
            });

            return {
              ok: true as const,
              data: formatPublicOrder(createdOrder),
            };
          });

          return txResult;
        } catch (error) {
          if (isUniqueConstraintViolation(error)) {
            const occupiedNumbers = await findUnavailableNumbers(
              prisma,
              campaign.id,
              uniqueNumbers,
            );

            if (occupiedNumbers.length > 0) {
              return fail(
                buildUnavailableNumbersError(occupiedNumbers, campaign.totalNumbers),
              );
            }

            if (attempt < MAX_TRANSACTION_ATTEMPTS - 1) {
              continue;
            }
          }

          if (isRetryableConcurrencyError(error) && attempt < MAX_TRANSACTION_ATTEMPTS - 1) {
            continue;
          }

          throw error;
        }
      }

      throw new Error("Não foi possível concluir a reserva atômica do Pedido.");
    },

    async getPublicOrderByCode(publicCode: string): Promise<PublicOrderDetail | null> {
      const normalizedCode = publicCode.trim().toUpperCase();
      if (!normalizedCode) {
        return null;
      }

      await reconcileExpiredOrdersAtomically(prisma, clock());

      const order = await prisma.order.findUnique({
        where: { publicCode: normalizedCode },
        include: PUBLIC_ORDER_INCLUDE,
      });

      if (!order) {
        return null;
      }

      return formatPublicOrder(order);
    },
  };
}
