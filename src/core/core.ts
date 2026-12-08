// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Matheus Izaias (@SaruAkaza)

import { createHash, randomInt } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { buildPaidNumbersCsv } from "./csv";
import { buildOrganizerDashboardData } from "./dashboard";
import { matchesOrderSearchQuery } from "./search";
import {
  reconcileExpiredOrdersAtomically,
  reconcileExpiredOrdersInTx,
} from "./expiration";
import { calculateCardFeeCents, formatNumberLabel } from "./format";
import { hashPassword, verifyPassword } from "./password";
import { buildStaticPixBrCode } from "./pix-brcode";
import { generatePixQrCodeDataUrl } from "./qrcode";
import { buildOrderReceipt, buildReceiptEmail } from "./receipt";
import { seedInitialData as runSeedInitialData } from "./seed";
import { buildWhatsappConfirmation } from "./whatsapp";
import type {
  AuthenticateOrganizerInput,
  AutomaticPixCredentials,
  AutomaticPixProvider,
  CampaignCounters,
  CampaignDrawAudit,
  CampaignMutationInput,
  CampaignStatus,
  CampaignWinnerResult,
  ChangeOrganizerPasswordInput,
  Core,
  CoreDependencies,
  CoreError,
  CoreResult,
  CreateOrderInput,
  CreateOrganizerInput,
  DeleteCampaignResult,
  DeleteOrderResult,
  DrawRandomWinnerInput,
  ExpireReservationsResult,
  HandlePixWebhookInput,
  ListOrdersByWhatsappInput,
  NumberStatus,
  OrderStatus,
  OrganizerAccount,
  OrganizerCampaignDetail,
  OrganizerCampaignOrdersFilter,
  OrganizerCampaignOrdersIndicators,
  OrganizerCampaignOrdersPanel,
  OrganizerCampaignSummary,
  OrganizerCampaignWinner,
  OrganizerDashboard,
  OrganizerDashboardFilter,
  OrganizerOrderItem,
  PaidNumbersCsvExport,
  PaymentMethod,
  PixMode,
  PixWebhookResult,
  PreviewSelectionInput,
  PublicCampaignDetail,
  PublicCampaignNumber,
  PublicCampaignSummary,
  PublicCampaignWinner,
  PublicOrderDetail,
  QuickPickInput,
  QuickPickResult,
  RegisterManualWinnerInput,
  SelectedNumberItem,
  SelectionSummary,
  WhatsappConfirmationResult,
  WhatsappDeliveryStatus,
  WinnerDrawMethod,
} from "./types";
import {
  type ValidatedCampaignData,
  normalizeBrazilianWhatsapp,
  validateCampaignInput,
  validateCreateOrganizerInput,
  validateOrderParticipantInput,
} from "./validation";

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
      cardMaxInstallments: true,
    },
  },
  allocations: {
    select: { number: true },
    orderBy: { number: "asc" },
  },
} as const;

const ORGANIZER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
} as const;

const ORGANIZER_CAMPAIGN_INCLUDE = {
  images: {
    orderBy: { sortOrder: "asc" },
  },
  winnerDrawnByOrganizer: {
    select: { id: true, name: true },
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
} satisfies Prisma.CampaignInclude;

const ORGANIZER_ORDER_INCLUDE = {
  campaign: {
    select: {
      id: true,
      slug: true,
      title: true,
      totalNumbers: true,
    },
  },
  confirmedByOrganizer: {
    select: {
      id: true,
      name: true,
    },
  },
  allocations: {
    select: { number: true },
    orderBy: { number: "asc" },
  },
} satisfies Prisma.OrderInclude;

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

function toAutomaticPixProvider(rawProvider: string | null): AutomaticPixProvider | null {
  if (rawProvider === "MERCADO_PAGO") {
    return rawProvider;
  }
  return null;
}

function toPaymentMethod(rawMethod: string): PaymentMethod {
  if (rawMethod === "CASH" || rawMethod === "CARD") {
    return rawMethod;
  }
  return "PIX";
}

function toOrderStatus(rawStatus: string): OrderStatus {
  if (rawStatus === "PAID" || rawStatus === "EXPIRED" || rawStatus === "CANCELLED") {
    return rawStatus;
  }
  return "RESERVED";
}

function toWhatsappStatus(rawStatus: string): WhatsappDeliveryStatus {
  return rawStatus === "SENT" ? "SENT" : "PENDING";
}

function toWinnerDrawMethod(rawMethod: string | null): WinnerDrawMethod {
  return rawMethod === "RANDOM" ? "RANDOM" : "MANUAL";
}

function buildManualWinnerWarning(
  numberStatus: NumberStatus,
  label: string,
): string | null {
  if (numberStatus === "PAID") {
    return null;
  }
  if (numberStatus === "RESERVED") {
    return `Atenção: o Número ${label} está apenas Reservado e ainda não foi Pago.`;
  }
  return `Atenção: o Número ${label} está Disponível e não está Pago.`;
}

interface CampaignWinnerRecord {
  totalNumbers: number;
  winnerNumber: number | null;
  winnerParticipantName: string | null;
  winnerOrderPublicCode: string | null;
  winnerNumberWasPaid: boolean | null;
  winnerDrawMethod: string | null;
  winnerDrawnAt: Date | null;
  winnerDrawnByOrganizerId: string | null;
  winnerAuditNote: string | null;
  winnerAuditJson: string | null;
  winnerDrawnByOrganizer?: { id: string; name: string } | null;
}

function parseWinnerAudit(campaign: CampaignWinnerRecord): CampaignDrawAudit {
  const method = toWinnerDrawMethod(campaign.winnerDrawMethod);
  const drawnAt = campaign.winnerDrawnAt ? campaign.winnerDrawnAt.toISOString() : "";
  const numberWasPaid = Boolean(campaign.winnerNumberWasPaid);
  const fallbackStatus: NumberStatus = numberWasPaid ? "PAID" : "AVAILABLE";

  if (campaign.winnerAuditJson) {
    try {
      const parsed = JSON.parse(campaign.winnerAuditJson) as Partial<CampaignDrawAudit>;
      const status =
        parsed.numberStatusAtRegistration === "PAID" ||
        parsed.numberStatusAtRegistration === "RESERVED" ||
        parsed.numberStatusAtRegistration === "AVAILABLE"
          ? parsed.numberStatusAtRegistration
          : fallbackStatus;
      return {
        method,
        drawnAt: typeof parsed.drawnAt === "string" ? parsed.drawnAt : drawnAt,
        organizerId:
          typeof parsed.organizerId === "string"
            ? parsed.organizerId
            : campaign.winnerDrawnByOrganizerId,
        organizerName:
          typeof parsed.organizerName === "string"
            ? parsed.organizerName
            : campaign.winnerDrawnByOrganizer?.name ?? null,
        numberWasPaid:
          typeof parsed.numberWasPaid === "boolean" ? parsed.numberWasPaid : numberWasPaid,
        numberStatusAtRegistration: status,
        note: typeof parsed.note === "string" ? parsed.note : campaign.winnerAuditNote,
        eligiblePaidCount:
          typeof parsed.eligiblePaidCount === "number" ? parsed.eligiblePaidCount : null,
        selectedIndex:
          typeof parsed.selectedIndex === "number" ? parsed.selectedIndex : null,
        poolHash: typeof parsed.poolHash === "string" ? parsed.poolHash : null,
      };
    } catch {
      // Fallback to scalar fields if JSON is malformed.
    }
  }

  return {
    method,
    drawnAt,
    organizerId: campaign.winnerDrawnByOrganizerId,
    organizerName: campaign.winnerDrawnByOrganizer?.name ?? null,
    numberWasPaid,
    numberStatusAtRegistration: fallbackStatus,
    note: campaign.winnerAuditNote,
    eligiblePaidCount: null,
    selectedIndex: null,
    poolHash: null,
  };
}

function isExternalVideoUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    return (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtu.be" ||
      host === "instagram.com" ||
      host === "instagr.am"
    );
  } catch {
    return false;
  }
}

function pickCoverImage<T extends { url: string }>(images: T[]): T | null {
  return images.find((image) => !isExternalVideoUrl(image.url)) ?? images[0] ?? null;
}

function formatPublicCampaignWinner(campaign: {
  totalNumbers: number;
  winnerNumber: number | null;
  winnerParticipantName: string | null;
  winnerNumberWasPaid: boolean | null;
  winnerDrawMethod: string | null;
  winnerDrawnAt: Date | null;
}): PublicCampaignWinner | null {
  if (campaign.winnerNumber === null || campaign.winnerDrawnAt === null) {
    return null;
  }

  return {
    number: campaign.winnerNumber,
    label: formatNumberLabel(campaign.winnerNumber, campaign.totalNumbers),
    participantName: campaign.winnerParticipantName,
    drawMethod: toWinnerDrawMethod(campaign.winnerDrawMethod),
    drawnAt: campaign.winnerDrawnAt.toISOString(),
    numberWasPaid: Boolean(campaign.winnerNumberWasPaid),
  };
}

function formatOrganizerCampaignWinner(
  campaign: CampaignWinnerRecord,
): OrganizerCampaignWinner | null {
  if (campaign.winnerNumber === null || campaign.winnerDrawnAt === null) {
    return null;
  }

  const label = formatNumberLabel(campaign.winnerNumber, campaign.totalNumbers);
  const audit = parseWinnerAudit(campaign);
  const numberWasPaid = Boolean(campaign.winnerNumberWasPaid);

  return {
    number: campaign.winnerNumber,
    label,
    participantName: campaign.winnerParticipantName,
    drawMethod: toWinnerDrawMethod(campaign.winnerDrawMethod),
    drawnAt: campaign.winnerDrawnAt.toISOString(),
    numberWasPaid,
    orderPublicCode: campaign.winnerOrderPublicCode,
    drawnByOrganizerName:
      campaign.winnerDrawnByOrganizer?.name ?? audit.organizerName ?? null,
    audit,
    warning:
      audit.method === "MANUAL"
        ? buildManualWinnerWarning(audit.numberStatusAtRegistration, label)
        : null,
  };
}

function matchesOrganizerOrderFilter(
  order: OrganizerOrderItem,
  filter?: OrganizerCampaignOrdersFilter,
): boolean {
  if (!filter) {
    return true;
  }
  if (filter.status && order.status !== filter.status) {
    return false;
  }
  if (filter.paymentMethod && order.paymentMethod !== filter.paymentMethod) {
    return false;
  }
  if (
    filter.whatsappStatus &&
    (order.status !== "PAID" || order.whatsappStatus !== filter.whatsappStatus)
  ) {
    return false;
  }

  return matchesOrderSearchQuery(
    {
      participantName: order.participantName,
      participantWhatsapp: order.participantWhatsapp,
      publicCode: order.publicCode,
      numbers: order.numbers,
    },
    filter.search,
  );
}

function formatOrganizerOrder(
  order: {
    id: string;
    publicCode: string;
    campaignId: string;
    participantName: string;
    participantWhatsapp: string;
    participantEmail: string | null;
    paymentMethod: string;
    cardFeeCents: number;
    totalCents: number;
    status: string;
    requestedNumbersJson: string;
    expiresAt: Date;
    paidAt: Date | null;
    whatsappStatus: string;
    whatsappSentAt: Date | null;
    createdAt: Date;
    campaign: {
      id: string;
      slug: string;
      title: string;
      totalNumbers: number;
    };
    confirmedByOrganizer: {
      id: string;
      name: string;
    } | null;
    allocations: Array<{ number: number }>;
  },
  receiptBaseUrl?: string,
): OrganizerOrderItem {
  const status = toOrderStatus(order.status);
  const numbers = parseRequestedNumbers(order.requestedNumbersJson, order.allocations);
  const numberItems = buildSelectionItems(numbers, order.campaign.totalNumbers);
  const whatsappPayload =
    status === "PAID"
      ? buildWhatsappConfirmation({
          participantName: order.participantName,
          participantWhatsapp: order.participantWhatsapp,
          campaignTitle: order.campaign.title,
          publicCode: order.publicCode,
          numberLabels: numberItems.map((item) => item.label),
          totalCents: order.totalCents,
          receiptBaseUrl,
        })
      : null;

  return {
    id: order.id,
    publicCode: order.publicCode,
    campaignId: order.campaignId,
    campaignSlug: order.campaign.slug,
    campaignTitle: order.campaign.title,
    participantName: order.participantName,
    participantWhatsapp: order.participantWhatsapp,
    participantEmail: order.participantEmail,
    paymentMethod: toPaymentMethod(order.paymentMethod),
    cardFeeCents: order.cardFeeCents,
    totalCents: order.totalCents,
    quantity: numbers.length,
    status,
    numbers: numberItems,
    createdAt: order.createdAt.toISOString(),
    expiresAt: order.expiresAt.toISOString(),
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    confirmedByOrganizer: order.confirmedByOrganizer
      ? { id: order.confirmedByOrganizer.id, name: order.confirmedByOrganizer.name }
      : null,
    whatsappStatus: toWhatsappStatus(order.whatsappStatus),
    whatsappSentAt: order.whatsappSentAt ? order.whatsappSentAt.toISOString() : null,
    whatsappConfirmationUrl: whatsappPayload?.url ?? null,
    whatsappConfirmationMessage: whatsappPayload?.message ?? null,
  };
}

function formatOrganizerAccount(organizer: {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}): OrganizerAccount {
  return {
    id: organizer.id,
    name: organizer.name,
    email: organizer.email,
    createdAt: organizer.createdAt.toISOString(),
  };
}

function formatOrganizerCampaignSummary(
  campaign: CampaignWinnerRecord & {
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    status: string;
    totalNumbers: number;
    unitPriceCents: number;
    maxNumbersPerOrder: number;
    reservationExpirationMinutes: number;
    pixMode: string;
    acceptsCash: boolean;
    acceptsCard: boolean;
    cardFeeBasisPoints: number;
    cardMaxInstallments: number;
    goalCents: number | null;
    coverImageUrl: string | null;
    createdAt: Date;
    updatedAt: Date;
    images: Array<{ id: string; url: string; alt: string; sortOrder: number }>;
    allocations: Array<{ order: { status: string } }>;
  },
): OrganizerCampaignSummary {
  const fallbackCover = pickCoverImage(campaign.images);
  const coverImage = campaign.coverImageUrl
    ? {
        id: "cover",
        url: campaign.coverImageUrl,
        alt: campaign.title,
        sortOrder: -1,
      }
    : fallbackCover
      ? {
          id: fallbackCover.id,
          url: fallbackCover.url,
          alt: fallbackCover.alt,
          sortOrder: fallbackCover.sortOrder,
        }
      : null;
  return {
    id: campaign.id,
    slug: campaign.slug,
    title: campaign.title,
    subtitle: campaign.subtitle,
    status: toCampaignStatus(campaign.status),
    totalNumbers: campaign.totalNumbers,
    unitPriceCents: campaign.unitPriceCents,
    maxNumbersPerOrder: campaign.maxNumbersPerOrder,
    reservationExpirationMinutes: campaign.reservationExpirationMinutes,
    pixMode: toPixMode(campaign.pixMode),
    acceptsCash: campaign.acceptsCash,
    acceptsCard: campaign.acceptsCard,
    cardFeeBasisPoints: campaign.cardFeeBasisPoints,
    cardMaxInstallments: campaign.cardMaxInstallments,
    goalCents: campaign.goalCents,
    coverImage,
    counters: buildCounters(campaign.totalNumbers, campaign.allocations),
    winner: formatOrganizerCampaignWinner(campaign),
    createdAt: campaign.createdAt.toISOString(),
    updatedAt: campaign.updatedAt.toISOString(),
  };
}

function formatOrganizerCampaignDetail(
  campaign: CampaignWinnerRecord & {
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    description: string;
    prizeDescription: string;
    drawRule: string;
    status: string;
    totalNumbers: number;
    unitPriceCents: number;
    maxNumbersPerOrder: number;
    reservationExpirationMinutes: number;
    pixMode: string;
    acceptsCash: boolean;
    acceptsCard: boolean;
    cardFeeBasisPoints: number;
    cardMaxInstallments: number;
    goalCents: number | null;
    coverImageUrl: string | null;
    pixKey: string | null;
    pixReceiverName: string | null;
    pixReceiverCity: string | null;
    automaticPixProvider: string | null;
    automaticPixAccessToken: string | null;
    automaticPixWebhookSecret: string | null;
    createdAt: Date;
    updatedAt: Date;
    images: Array<{ id: string; url: string; alt: string; sortOrder: number }>;
    allocations: Array<{ order: { status: string } }>;
  },
): OrganizerCampaignDetail {
  return {
    id: campaign.id,
    slug: campaign.slug,
    title: campaign.title,
    subtitle: campaign.subtitle,
    description: campaign.description,
    prizeDescription: campaign.prizeDescription,
    drawRule: campaign.drawRule,
    coverImageUrl: campaign.coverImageUrl,
    status: toCampaignStatus(campaign.status),
    totalNumbers: campaign.totalNumbers,
    unitPriceCents: campaign.unitPriceCents,
    maxNumbersPerOrder: campaign.maxNumbersPerOrder,
    reservationExpirationMinutes: campaign.reservationExpirationMinutes,
    pixMode: toPixMode(campaign.pixMode),
    acceptsCash: campaign.acceptsCash,
    acceptsCard: campaign.acceptsCard,
    cardFeeBasisPoints: campaign.cardFeeBasisPoints,
    cardMaxInstallments: campaign.cardMaxInstallments,
    goalCents: campaign.goalCents,
    pixKey: campaign.pixKey,
    pixReceiverName: campaign.pixReceiverName,
    pixReceiverCity: campaign.pixReceiverCity,
    automaticPixProvider: toAutomaticPixProvider(campaign.automaticPixProvider),
    hasAutomaticPixAccessToken: Boolean(campaign.automaticPixAccessToken),
    hasAutomaticPixWebhookSecret: Boolean(campaign.automaticPixWebhookSecret),
    images: campaign.images.map((img) => ({
      id: img.id,
      url: img.url,
      alt: img.alt,
      sortOrder: img.sortOrder,
    })),
    counters: buildCounters(campaign.totalNumbers, campaign.allocations),
    winner: formatOrganizerCampaignWinner(campaign),
    createdAt: campaign.createdAt.toISOString(),
    updatedAt: campaign.updatedAt.toISOString(),
  };
}

function buildCampaignPersistenceData(
  data: ValidatedCampaignData,
  existingCredentials?: {
    automaticPixAccessToken: string | null;
    automaticPixWebhookSecret: string | null;
  },
) {
  const usesMercadoPago = data.pixMode === "AUTOMATIC" || data.acceptsCard;
  const automaticPixAccessToken = usesMercadoPago
    ? data.automaticPixAccessToken ?? existingCredentials?.automaticPixAccessToken ?? null
    : null;
  const automaticPixWebhookSecret = !usesMercadoPago
    ? null
    : data.clearAutomaticPixWebhookSecret
      ? null
      : data.automaticPixWebhookSecret ?? existingCredentials?.automaticPixWebhookSecret ?? null;

  return {
    title: data.title,
    slug: data.slug,
    subtitle: data.subtitle,
    description: data.description,
    prizeDescription: data.prizeDescription,
    drawRule: data.drawRule,
    status: data.status,
    totalNumbers: data.totalNumbers,
    unitPriceCents: data.unitPriceCents,
    maxNumbersPerOrder: data.maxNumbersPerOrder,
    reservationExpirationMinutes: data.reservationExpirationMinutes,
    pixMode: data.pixMode,
    acceptsCash: data.acceptsCash,
    acceptsCard: data.acceptsCard,
    cardFeeBasisPoints: data.cardFeeBasisPoints,
    cardMaxInstallments: data.cardMaxInstallments,
    goalCents: data.goalCents,
    coverImageUrl: data.coverImageUrl,
    pixKey: data.pixKey,
    pixReceiverName: data.pixReceiverName,
    pixReceiverCity: data.pixReceiverCity,
    automaticPixProvider: usesMercadoPago ? data.automaticPixProvider : null,
    automaticPixAccessToken,
    automaticPixWebhookSecret,
  };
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
  cardFeeCents: number;
  totalCents: number;
  status: string;
  requestedNumbersJson: string;
  pixCopyPaste: string | null;
  pixQrCodeDataUrl: string | null;
  checkoutUrl: string | null;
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
    cardMaxInstallments: number;
  };
  allocations: Array<{ number: number }>;
}): PublicOrderDetail {
  const status = toOrderStatus(order.status);
  const paymentMethod = toPaymentMethod(order.paymentMethod);
  const numbers = parseRequestedNumbers(order.requestedNumbersJson, order.allocations);
  const showPixInstructions = status === "RESERVED" && paymentMethod === "PIX";
  const showCardCheckout = status === "RESERVED" && paymentMethod === "CARD";
  const subtotalCents = numbers.length * order.campaign.unitPriceCents;
  const numberItems = buildSelectionItems(numbers, order.campaign.totalNumbers);
  const receipt =
    status === "PAID" && order.paidAt
      ? buildOrderReceipt({
          publicCode: order.publicCode,
          participantName: order.participantName,
          campaignTitle: order.campaign.title,
          numberLabels: numberItems.map((item) => item.label),
          totalCents: order.totalCents,
          paidAt: order.paidAt,
        })
      : null;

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
    subtotalCents,
    cardFeeCents: order.cardFeeCents,
    totalCents: order.totalCents,
    cardMaxInstallments: order.campaign.cardMaxInstallments,
    numbers: numberItems,
    createdAt: order.createdAt.toISOString(),
    expiresAt: order.expiresAt.toISOString(),
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    pixCopyPaste: showPixInstructions ? order.pixCopyPaste : null,
    pixQrCodeDataUrl: showPixInstructions ? order.pixQrCodeDataUrl : null,
    checkoutUrl: showCardCheckout ? order.checkoutUrl : null,
    receipt,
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
  const hasCustomRandom = typeof deps.random === "function";
  const random = deps.random ?? Math.random;
  const clock = deps.clock ?? (() => new Date());
  const environment = deps.environment ?? "development";
  const mailer = deps.mailer ?? null;
  const whatsappNotifier = deps.whatsappNotifier ?? null;
  const appUrl = deps.appUrl?.trim() || undefined;
  const pixGateway = deps.pixGateway ?? null;
  const logger = deps.logger ?? console;

  type PaymentConfirmation = {
    orderId: string;
    order: PublicOrderDetail;
    newlyPaid: boolean;
    participantEmail: string | null;
    participantWhatsapp: string;
  };

  /**
   * Confirma o pagamento de um Pedido de forma atômica e idempotente.
   * `newlyPaid` só é verdadeiro na transição efetiva para Pago.
   */
  async function confirmOrderPaymentInDb(
    locator: { publicCode: string } | { id: string },
    options?: { confirmedByOrganizerId?: string },
  ): Promise<CoreResult<PaymentConfirmation>> {
    const whereClause =
      "publicCode" in locator
        ? (() => {
            const code = typeof locator.publicCode === "string" ? locator.publicCode.trim().toUpperCase() : "";
            return code ? { publicCode: code } : null;
          })()
        : (() => {
            const id = typeof locator.id === "string" ? locator.id.trim() : "";
            return id ? { id } : null;
          })();
    const confirmedByOrganizerId = options?.confirmedByOrganizerId ?? null;

    for (let attempt = 0; attempt < MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
      const now = clock();
      try {
        return await prisma.$transaction(async (tx) => {
          await reconcileExpiredOrdersInTx(tx, now);

          const existing = whereClause
            ? await tx.order.findUnique({
                where: whereClause,
                select: {
                  id: true,
                  status: true,
                  campaignId: true,
                  requestedNumbersJson: true,
                  campaign: { select: { totalNumbers: true } },
                },
              })
            : null;
          if (!existing) {
            return fail<PaymentConfirmation>({
              code: "ORDER_NOT_FOUND",
              message: "Pedido não encontrado.",
            });
          }

          if (existing.status === "PAID") {
            const order = await tx.order.findUniqueOrThrow({
              where: { id: existing.id },
              include: PUBLIC_ORDER_INCLUDE,
            });
            return {
              ok: true as const,
              data: {
                orderId: existing.id,
                order: formatPublicOrder(order),
                newlyPaid: false,
                participantEmail: order.participantEmail,
                participantWhatsapp: order.participantWhatsapp,
              },
            };
          }

          if (existing.status === "EXPIRED") {
            // Pagamento chegou após a expiração: reativa se todos os Números seguem livres.
            const numbers = parseRequestedNumbers(existing.requestedNumbersJson, []);
            const unavailable = await findUnavailableNumbers(tx, existing.campaignId, numbers);
            if (unavailable.length > 0) {
              const labels = unavailable
                .map((number) => formatNumberLabel(number, existing.campaign.totalNumbers))
                .join(", ");
              return fail<PaymentConfirmation>({
                code: "PAYMENT_CONFLICT",
                message: `Pagamento recebido após a expiração, mas os Números ${labels} já pertencem a outro Pedido. Estorne ou realoque manualmente.`,
                unavailableNumbers: unavailable,
              });
            }

            const reactivated = await tx.order.update({
              where: { id: existing.id },
              data: {
                status: "PAID",
                paidAt: now,
                updatedAt: now,
                ...(confirmedByOrganizerId ? { confirmedByOrganizerId } : {}),
                allocations: {
                  create: numbers.map((number) => ({
                    campaignId: existing.campaignId,
                    number,
                    createdAt: now,
                  })),
                },
              },
              include: PUBLIC_ORDER_INCLUDE,
            });
            return {
              ok: true as const,
              data: {
                orderId: existing.id,
                order: formatPublicOrder(reactivated),
                newlyPaid: true,
                participantEmail: reactivated.participantEmail,
                participantWhatsapp: reactivated.participantWhatsapp,
              },
            };
          }

          if (existing.status !== "RESERVED") {
            return fail<PaymentConfirmation>({
              code: "ORDER_NOT_PAYABLE",
              message: "Este Pedido não está mais aguardando pagamento.",
            });
          }

          const updatedResult = await tx.order.updateMany({
            where: { id: existing.id, status: "RESERVED" },
            data: {
              status: "PAID",
              paidAt: now,
              updatedAt: now,
              ...(confirmedByOrganizerId ? { confirmedByOrganizerId } : {}),
            },
          });

          if (updatedResult.count === 0) {
            const current = await tx.order.findUnique({
              where: { id: existing.id },
              include: PUBLIC_ORDER_INCLUDE,
            });
            if (current?.status === "PAID") {
              return {
                ok: true as const,
                data: {
                  orderId: current.id,
                  order: formatPublicOrder(current),
                  newlyPaid: false,
                  participantEmail: current.participantEmail,
                  participantWhatsapp: current.participantWhatsapp,
                },
              };
            }
            return fail<PaymentConfirmation>({
              code: "ORDER_NOT_PAYABLE",
              message: "Este Pedido não está mais aguardando pagamento.",
            });
          }

          const updated = await tx.order.findUniqueOrThrow({
            where: { id: existing.id },
            include: PUBLIC_ORDER_INCLUDE,
          });

          return {
            ok: true as const,
            data: {
              orderId: existing.id,
              order: formatPublicOrder(updated),
              newlyPaid: true,
              participantEmail: updated.participantEmail,
              participantWhatsapp: updated.participantWhatsapp,
            },
          };
        });
      } catch (error) {
        if (
          (isRetryableConcurrencyError(error) || isUniqueConstraintViolation(error)) &&
          attempt < MAX_TRANSACTION_ATTEMPTS - 1
        ) {
          continue;
        }
        throw error;
      }
    }

    throw new Error("Não foi possível confirmar o pagamento do Pedido.");
  }

  /**
   * Envia o Comprovante por e-mail sem jamais propagar falhas: o pagamento já
   * está confirmado e não pode ser revertido por problema no provedor.
   */
  async function notifyReceiptByEmail(
    order: PublicOrderDetail,
    participantEmail: string | null,
  ): Promise<void> {
    if (!mailer || !participantEmail || !order.receipt) {
      return;
    }
    try {
      await mailer.send(buildReceiptEmail(order.receipt, participantEmail));
    } catch (error) {
      logger.error(
        `[e-mail] Falha ao enviar Comprovante do Pedido ${order.publicCode}:`,
        error,
      );
    }
  }

  /**
   * Envia confirmação automática por WhatsApp (quando Evolution API estiver configurada)
   * sem jamais propagar falhas: se falhar, mantém whatsappStatus PENDING para envio manual.
   */
  async function notifyReceiptByWhatsapp(
    order: PublicOrderDetail,
    participantWhatsapp: string,
    receiptBaseUrl?: string,
  ): Promise<void> {
    if (!whatsappNotifier || !participantWhatsapp) {
      return;
    }

    try {
      const payload = buildWhatsappConfirmation({
        participantName: order.participantName,
        participantWhatsapp,
        campaignTitle: order.campaignTitle,
        publicCode: order.publicCode,
        numberLabels: order.numbers.map((item) => item.label),
        totalCents: order.totalCents,
        receiptBaseUrl: receiptBaseUrl?.trim() || appUrl,
      });

      await whatsappNotifier.send({
        to: `55${participantWhatsapp}`,
        text: payload.message,
      });

      const sentAt = clock();
      await prisma.order.update({
        where: { publicCode: order.publicCode },
        data: {
          whatsappStatus: "SENT",
          whatsappSentAt: sentAt,
          updatedAt: sentAt,
        },
      });
    } catch (error) {
      logger.error(
        `[whatsapp] Falha ao enviar confirmação automática do Pedido ${order.publicCode}:`,
        error,
      );
    }
  }

  async function confirmAndNotifyOrderPayment(
    locator: { publicCode: string } | { id: string },
    options?: { confirmedByOrganizerId?: string; receiptBaseUrl?: string },
  ): Promise<CoreResult<PaymentConfirmation>> {
    const result = await confirmOrderPaymentInDb(locator, options);
    if (!result.ok) {
      return result;
    }
    if (result.data.newlyPaid) {
      await notifyReceiptByEmail(result.data.order, result.data.participantEmail);
      await notifyReceiptByWhatsapp(
        result.data.order,
        result.data.participantWhatsapp,
        options?.receiptBaseUrl,
      );
    }
    return result;
  }

  async function confirmOrderPayment(
    publicCode: string,
  ): Promise<CoreResult<{ order: PublicOrderDetail; newlyPaid: boolean }>> {
    const result = await confirmAndNotifyOrderPayment({ publicCode });
    if (!result.ok) {
      return result;
    }
    return { ok: true, data: { order: result.data.order, newlyPaid: result.data.newlyPaid } };
  }

  async function setOrderWhatsappStatus(
    actorOrganizerId: string,
    orderId: string,
    status: WhatsappDeliveryStatus,
    options?: { receiptBaseUrl?: string },
  ): Promise<CoreResult<OrganizerOrderItem>> {
    const actorResult = await requireActorOrganizer(actorOrganizerId);
    if (!actorResult.ok) {
      return actorResult;
    }

    if (status !== "PENDING" && status !== "SENT") {
      return fail({
        code: "INVALID_WHATSAPP_STATUS",
        message: "Status de envio no WhatsApp inválido.",
      });
    }

    const normalizedId = typeof orderId === "string" ? orderId.trim() : "";
    const existing = normalizedId
      ? await prisma.order.findUnique({
          where: { id: normalizedId },
          select: { id: true, status: true },
        })
      : null;

    if (!existing) {
      return fail({
        code: "ORDER_NOT_FOUND",
        message: "Pedido não encontrado.",
      });
    }

    if (existing.status !== "PAID") {
      return fail({
        code: "ORDER_NOT_PAID",
        message: "A confirmação no WhatsApp só está disponível para Pedidos Pagos.",
      });
    }

    const now = clock();
    const updated = await prisma.order.update({
      where: { id: existing.id },
      data: {
        whatsappStatus: status,
        whatsappSentAt: status === "SENT" ? now : null,
        updatedAt: now,
      },
      include: ORGANIZER_ORDER_INCLUDE,
    });

    return {
      ok: true,
      data: formatOrganizerOrder(updated, options?.receiptBaseUrl),
    };
  }

  async function findOrganizerAccountById(
    organizerId: string,
  ): Promise<OrganizerAccount | null> {
    const normalizedId = typeof organizerId === "string" ? organizerId.trim() : "";
    if (!normalizedId) {
      return null;
    }

    const organizer = await prisma.organizer.findUnique({
      where: { id: normalizedId },
      select: ORGANIZER_PUBLIC_SELECT,
    });

    return organizer ? formatOrganizerAccount(organizer) : null;
  }

  async function requireActorOrganizer(
    actorOrganizerId: string,
  ): Promise<CoreResult<OrganizerAccount>> {
    const organizer = await findOrganizerAccountById(actorOrganizerId);
    if (!organizer) {
      return fail({
        code: "UNAUTHORIZED",
        message: "Sessão de Organizador necessária ou expirada.",
      });
    }

    return { ok: true, data: organizer };
  }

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
        acceptsCard: true,
        cardFeeBasisPoints: true,
        cardMaxInstallments: true,
        pixKey: true,
        pixReceiverName: true,
        pixReceiverCity: true,
        automaticPixProvider: true,
        automaticPixAccessToken: true,
        automaticPixWebhookSecret: true,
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

  function automaticPixCredentialsOf(campaign: {
    automaticPixProvider: string | null;
    automaticPixAccessToken: string | null;
    automaticPixWebhookSecret: string | null;
  }): AutomaticPixCredentials | null {
    const provider = toAutomaticPixProvider(campaign.automaticPixProvider);
    const accessToken = campaign.automaticPixAccessToken?.trim() ?? "";
    if (!provider || !accessToken) {
      return null;
    }
    return {
      provider,
      accessToken,
      webhookSecret: campaign.automaticPixWebhookSecret?.trim() || null,
    };
  }

  /**
   * Executa a etapa externa de cobrança/checkout para uma Reserva recém-criada.
   * Em caso de falha, cancela a Reserva para não prender Números sem pagamento.
   */
  async function attachOrderPaymentStep(input: {
    publicCode: string;
    logPrefix: string;
    errorCode: "PIX_GATEWAY_ERROR" | "CARD_GATEWAY_ERROR";
    errorMessage: string;
    buildOrderUpdate: () => Promise<{
      gatewayPaymentId?: string;
      pixCopyPaste?: string;
      pixQrCodeDataUrl?: string;
      checkoutUrl?: string;
    }>;
  }): Promise<CoreResult<PublicOrderDetail>> {
    try {
      const data = await input.buildOrderUpdate();
      const updated = await prisma.order.update({
        where: { publicCode: input.publicCode },
        data,
        include: PUBLIC_ORDER_INCLUDE,
      });
      return { ok: true, data: formatPublicOrder(updated) };
    } catch (error) {
      logger.error(`${input.logPrefix} Falha no Pedido ${input.publicCode}:`, error);
      await cancelReservationAfterGatewayFailure(input.publicCode);
      return fail({
        code: input.errorCode,
        message: input.errorMessage,
      });
    }
  }

  /**
   * Gera a cobrança dinâmica no gateway para uma Reserva já criada. Se o gateway
   * falhar, a Reserva é cancelada para não travar Números sem forma de pagamento.
   */
  async function attachAutomaticPixCharge(input: {
    publicCode: string;
    credentials: AutomaticPixCredentials;
    campaignSlug: string;
    campaignTitle: string;
    totalCents: number;
    participantName: string;
    participantEmail: string | null;
    expiresAt: Date;
  }): Promise<CoreResult<PublicOrderDetail>> {
    return attachOrderPaymentStep({
      publicCode: input.publicCode,
      logPrefix: "[pix]",
      errorCode: "PIX_GATEWAY_ERROR",
      errorMessage:
        "Não foi possível gerar a cobrança Pix agora. Seus Números foram liberados; tente novamente em instantes.",
      buildOrderUpdate: async () => {
        if (!pixGateway) {
          throw new Error("Gateway Pix não configurado.");
        }
        const charge = await pixGateway.createCharge({
          credentials: input.credentials,
          campaignSlug: input.campaignSlug,
          publicCode: input.publicCode,
          description: `${input.campaignTitle} — Pedido ${input.publicCode}`,
          amountCents: input.totalCents,
          payerName: input.participantName,
          payerEmail: input.participantEmail,
          expiresAt: input.expiresAt,
        });
        const pixQrCodeDataUrl = await generatePixQrCodeDataUrl(charge.copyPaste);
        return {
          gatewayPaymentId: charge.gatewayPaymentId,
          pixCopyPaste: charge.copyPaste,
          pixQrCodeDataUrl,
        };
      },
    });
  }

  /**
   * Cria a preferência de Checkout Pro para pagamento com Cartão. Em caso de falha
   * no provedor, cancela a Reserva para não prender os Números sem link de pagamento.
   */
  async function attachCardCheckoutPreference(input: {
    publicCode: string;
    credentials: AutomaticPixCredentials;
    campaignSlug: string;
    campaignTitle: string;
    totalCents: number;
    maxInstallments: number;
    participantName: string;
    participantEmail: string | null;
    expiresAt: Date;
    returnBaseUrl?: string | null;
  }): Promise<CoreResult<PublicOrderDetail>> {
    return attachOrderPaymentStep({
      publicCode: input.publicCode,
      logPrefix: "[cartao]",
      errorCode: "CARD_GATEWAY_ERROR",
      errorMessage:
        "Não foi possível iniciar o pagamento com Cartão agora. Seus Números foram liberados; tente novamente em instantes.",
      buildOrderUpdate: async () => {
        if (!pixGateway?.createCardCheckout) {
          throw new Error("Adaptador de Checkout Pro não configurado.");
        }
        const preference = await pixGateway.createCardCheckout({
          credentials: input.credentials,
          campaignSlug: input.campaignSlug,
          campaignTitle: input.campaignTitle,
          publicCode: input.publicCode,
          description: `${input.campaignTitle} — Pedido ${input.publicCode}`,
          amountCents: input.totalCents,
          maxInstallments: input.maxInstallments,
          payerName: input.participantName,
          payerEmail: input.participantEmail,
          expiresAt: input.expiresAt,
          returnBaseUrl: input.returnBaseUrl,
        });
        return { checkoutUrl: preference.checkoutUrl };
      },
    });
  }

  /** Cancela uma Reserva recém-criada cuja cobrança dinâmica falhou, liberando os Números. */
  async function cancelReservationAfterGatewayFailure(publicCode: string): Promise<void> {
    const now = clock();
    await prisma.$transaction([
      prisma.order.updateMany({
        where: { publicCode, status: "RESERVED" },
        data: { status: "CANCELLED", updatedAt: now },
      }),
      prisma.numberAllocation.deleteMany({
        where: { order: { publicCode, status: "CANCELLED" } },
      }),
    ]);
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

      return campaigns.map((campaign) => {
        const fallbackCover = pickCoverImage(campaign.images);
        const coverImage = campaign.coverImageUrl
          ? {
              id: "cover",
              url: campaign.coverImageUrl,
              alt: campaign.title,
              sortOrder: -1,
            }
          : fallbackCover
            ? {
                id: fallbackCover.id,
                url: fallbackCover.url,
                alt: fallbackCover.alt,
                sortOrder: fallbackCover.sortOrder,
              }
            : null;
        return {
          id: campaign.id,
          slug: campaign.slug,
          title: campaign.title,
          subtitle: campaign.subtitle,
          status: toCampaignStatus(campaign.status),
          totalNumbers: campaign.totalNumbers,
          unitPriceCents: campaign.unitPriceCents,
          maxNumbersPerOrder: campaign.maxNumbersPerOrder,
          coverImage,
          counters: buildCounters(campaign.totalNumbers, campaign.allocations),
          winner: formatPublicCampaignWinner(campaign),
        };
      });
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
        coverImageUrl: campaign.coverImageUrl,
        status: toCampaignStatus(campaign.status),
        totalNumbers: campaign.totalNumbers,
        unitPriceCents: campaign.unitPriceCents,
        maxNumbersPerOrder: campaign.maxNumbersPerOrder,
        reservationExpirationMinutes: campaign.reservationExpirationMinutes,
        pixMode: toPixMode(campaign.pixMode),
        acceptsCash: campaign.acceptsCash,
        acceptsCard: campaign.acceptsCard,
        cardFeeBasisPoints: campaign.cardFeeBasisPoints,
        cardMaxInstallments: campaign.cardMaxInstallments,
        images: campaign.images.map((img) => ({
          id: img.id,
          url: img.url,
          alt: img.alt,
          sortOrder: img.sortOrder,
        })),
        counters: buildCounters(campaign.totalNumbers, campaign.allocations),
        numbers,
        winner: formatPublicCampaignWinner(campaign),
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

      if (participant.paymentMethod === "CARD" && !campaign.acceptsCard) {
        return fail({
          code: "PAYMENT_METHOD_NOT_AVAILABLE",
          message: "Esta Campanha não aceita pagamento com Cartão.",
        });
      }

      const pixMode = toPixMode(campaign.pixMode);
      const pixKey = campaign.pixKey?.trim() ?? "";
      const pixReceiverName = campaign.pixReceiverName?.trim() ?? "";
      const pixReceiverCity = campaign.pixReceiverCity?.trim() ?? "";
      const useAutomaticPix = participant.paymentMethod === "PIX" && pixMode === "AUTOMATIC";
      const useCardCheckout = participant.paymentMethod === "CARD";
      const automaticCredentials =
        useAutomaticPix || useCardCheckout ? automaticPixCredentialsOf(campaign) : null;

      if (useAutomaticPix && (!automaticCredentials || !pixGateway)) {
        return fail({
          code: "PIX_NOT_CONFIGURED",
          message: "O pagamento via Pix Automático ainda não está configurado nesta Campanha.",
        });
      }

      if (useCardCheckout && (!automaticCredentials || !pixGateway?.createCardCheckout)) {
        return fail({
          code: "CARD_NOT_CONFIGURED",
          message: "O pagamento com Cartão ainda não está configurado nesta Campanha.",
        });
      }

      if (
        participant.paymentMethod === "PIX" &&
        !useAutomaticPix &&
        (!pixKey || !pixReceiverName || !pixReceiverCity)
      ) {
        return fail({
          code: "PIX_NOT_CONFIGURED",
          message: "O pagamento via Pix Estático ainda não está configurado nesta Campanha.",
        });
      }

      const subtotalCents = uniqueNumbers.length * campaign.unitPriceCents;
      const cardFeeCents = useCardCheckout
        ? calculateCardFeeCents(subtotalCents, campaign.cardFeeBasisPoints)
        : 0;
      const totalCents = subtotalCents + cardFeeCents;
      const requestedNumbersJson = JSON.stringify(uniqueNumbers);

      for (let attempt = 0; attempt < MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
        const now = clock();
        const expiresAt = new Date(
          now.getTime() + campaign.reservationExpirationMinutes * 60_000,
        );
        const publicCode = generatePublicCodeCandidate(random, attempt);

        let pixCopyPaste: string | null = null;
        let pixQrCodeDataUrl: string | null = null;
        if (participant.paymentMethod === "PIX" && !useAutomaticPix) {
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
                cardFeeCents,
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

          if (!txResult.ok) {
            return txResult;
          }

          if (useAutomaticPix && automaticCredentials && pixGateway) {
            return await attachAutomaticPixCharge({
              publicCode,
              credentials: automaticCredentials,
              campaignSlug: campaign.slug,
              campaignTitle: campaign.title,
              totalCents,
              participantName: participant.participantName,
              participantEmail: participant.participantEmail,
              expiresAt,
            });
          }

          if (useCardCheckout && automaticCredentials && pixGateway?.createCardCheckout) {
            return await attachCardCheckoutPreference({
              publicCode,
              credentials: automaticCredentials,
              campaignSlug: campaign.slug,
              campaignTitle: campaign.title,
              totalCents,
              maxInstallments: campaign.cardMaxInstallments,
              participantName: participant.participantName,
              participantEmail: participant.participantEmail,
              expiresAt,
              returnBaseUrl: input.returnBaseUrl,
            });
          }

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

    async listOrdersByWhatsapp(
      input: ListOrdersByWhatsappInput,
    ): Promise<CoreResult<PublicOrderDetail[]>> {
      const whatsapp = normalizeBrazilianWhatsapp(input.whatsapp);
      if (!whatsapp) {
        return fail({
          code: "INVALID_WHATSAPP",
          message: "Informe um número de WhatsApp válido com DDD.",
        });
      }

      await reconcileExpiredOrdersAtomically(prisma, clock());

      const campaignSlug =
        typeof input.campaignSlug === "string" ? input.campaignSlug.trim() : "";

      const orders = await prisma.order.findMany({
        where: {
          participantWhatsapp: whatsapp,
          campaign: {
            status: { not: "DRAFT" },
            ...(campaignSlug ? { slug: campaignSlug } : {}),
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: PUBLIC_ORDER_INCLUDE,
      });

      return { ok: true, data: orders.map(formatPublicOrder) };
    },

    isPaymentSimulatorEnabled(): boolean {
      return environment !== "production";
    },

    async simulatePaymentApproval(
      publicCode: string,
    ): Promise<CoreResult<PublicOrderDetail>> {
      if (environment === "production") {
        return fail({
          code: "SIMULATOR_DISABLED",
          message: "O Simulador Local de pagamento não está disponível em produção.",
        });
      }

      const confirmed = await confirmOrderPayment(publicCode);
      if (!confirmed.ok) {
        return confirmed;
      }
      return { ok: true, data: confirmed.data.order };
    },

    async handlePixWebhook(
      input: HandlePixWebhookInput,
    ): Promise<CoreResult<PixWebhookResult>> {
      const slug = typeof input.campaignSlug === "string" ? input.campaignSlug.trim() : "";
      const campaign = slug
        ? await prisma.campaign.findUnique({
            where: { slug },
            select: {
              id: true,
              pixMode: true,
              acceptsCard: true,
              automaticPixProvider: true,
              automaticPixAccessToken: true,
              automaticPixWebhookSecret: true,
            },
          })
        : null;
      if (!campaign) {
        return fail({ code: "CAMPAIGN_NOT_FOUND", message: "Campanha não encontrada." });
      }

      const credentials = automaticPixCredentialsOf(campaign);
      const acceptsGatewayWebhook =
        toPixMode(campaign.pixMode) === "AUTOMATIC" || campaign.acceptsCard;
      if (!acceptsGatewayWebhook || !credentials || !pixGateway) {
        return fail({
          code: "PIX_NOT_CONFIGURED",
          message: "Esta Campanha não está configurada com Pix Automático ou Cartão.",
        });
      }

      const resolution = await pixGateway.resolveNotification({
        credentials,
        request: input.request,
      });
      if (resolution.kind === "INVALID") {
        return fail({
          code: "INVALID_WEBHOOK",
          message: "Notificação de pagamento com assinatura inválida.",
        });
      }
      if (resolution.kind === "IGNORED") {
        return { ok: true, data: { outcome: "IGNORED", publicCode: null } };
      }

      const order = await prisma.order.findFirst({
        where: {
          campaignId: campaign.id,
          OR: [
            { gatewayPaymentId: resolution.gatewayPaymentId },
            ...(resolution.externalReference
              ? [{ publicCode: resolution.externalReference.trim().toUpperCase() }]
              : []),
          ],
        },
        select: { publicCode: true, totalCents: true },
      });
      if (!order) {
        return fail({
          code: "ORDER_NOT_FOUND",
          message: "Nenhum Pedido corresponde a este pagamento.",
        });
      }

      if (resolution.status !== "APPROVED") {
        return { ok: true, data: { outcome: "IGNORED", publicCode: order.publicCode } };
      }

      if (resolution.amountCents < order.totalCents) {
        logger.warn(
          `[pix] Pagamento ${resolution.gatewayPaymentId} com valor inferior ao Pedido ${order.publicCode}.`,
        );
        return fail({
          code: "PAYMENT_AMOUNT_MISMATCH",
          message: "O valor pago é inferior ao valor do Pedido.",
        });
      }

      const confirmed = await confirmOrderPayment(order.publicCode);
      if (!confirmed.ok) {
        return confirmed;
      }

      return {
        ok: true,
        data: {
          outcome: confirmed.data.newlyPaid ? "CONFIRMED" : "ALREADY_PAID",
          publicCode: order.publicCode,
        },
      };
    },

    async authenticateOrganizer(
      input: AuthenticateOrganizerInput,
    ): Promise<CoreResult<OrganizerAccount>> {
      const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
      const password = typeof input.password === "string" ? input.password : "";

      if (!email || !password) {
        return fail({
          code: "INVALID_CREDENTIALS",
          message: "E-mail ou senha inválidos.",
        });
      }

      const organizer = await prisma.organizer.findUnique({
        where: { email },
        select: {
          id: true,
          name: true,
          email: true,
          passwordHash: true,
          createdAt: true,
        },
      });

      if (!organizer || !verifyPassword(password, organizer.passwordHash)) {
        return fail({
          code: "INVALID_CREDENTIALS",
          message: "E-mail ou senha inválidos.",
        });
      }

      return {
        ok: true,
        data: formatOrganizerAccount(organizer),
      };
    },

    async getOrganizerById(organizerId: string): Promise<OrganizerAccount | null> {
      return findOrganizerAccountById(organizerId);
    },

    async listOrganizers(
      actorOrganizerId: string,
    ): Promise<CoreResult<OrganizerAccount[]>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      const organizers = await prisma.organizer.findMany({
        orderBy: { createdAt: "asc" },
        select: ORGANIZER_PUBLIC_SELECT,
      });

      return {
        ok: true,
        data: organizers.map(formatOrganizerAccount),
      };
    },

    async createOrganizer(
      actorOrganizerId: string,
      input: CreateOrganizerInput,
    ): Promise<CoreResult<OrganizerAccount>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      const validated = validateCreateOrganizerInput(input);
      if (!validated.ok) {
        return fail(validated.error);
      }

      const existing = await prisma.organizer.findUnique({
        where: { email: validated.data.email },
        select: { id: true },
      });
      if (existing) {
        return fail({
          code: "ORGANIZER_EMAIL_EXISTS",
          message: "Já existe um Organizador cadastrado com este e-mail.",
        });
      }

      try {
        const created = await prisma.organizer.create({
          data: {
            name: validated.data.name,
            email: validated.data.email,
            passwordHash: hashPassword(validated.data.password),
          },
          select: ORGANIZER_PUBLIC_SELECT,
        });

        return {
          ok: true,
          data: formatOrganizerAccount(created),
        };
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return fail({
            code: "ORGANIZER_EMAIL_EXISTS",
            message: "Já existe um Organizador cadastrado com este e-mail.",
          });
        }
        throw error;
      }
    },

    async changeOrganizerPassword(
      actorOrganizerId: string,
      input: ChangeOrganizerPasswordInput,
    ): Promise<CoreResult<{ changed: true }>> {
      const normalizedActorId =
        typeof actorOrganizerId === "string" ? actorOrganizerId.trim() : "";
      if (!normalizedActorId) {
        return fail({
          code: "UNAUTHORIZED",
          message: "Sessão de Organizador necessária ou expirada.",
        });
      }

      const actor = await prisma.organizer.findUnique({
        where: { id: normalizedActorId },
        select: { id: true, passwordHash: true },
      });
      if (!actor) {
        return fail({
          code: "UNAUTHORIZED",
          message: "Sessão de Organizador necessária ou expirada.",
        });
      }

      const currentPassword =
        typeof input.currentPassword === "string" ? input.currentPassword : "";
      if (!verifyPassword(currentPassword, actor.passwordHash)) {
        return fail({
          code: "INVALID_CREDENTIALS",
          message: "Senha atual incorreta.",
        });
      }

      const newPassword =
        typeof input.newPassword === "string" ? input.newPassword : "";
      if (newPassword.trim().length < 6) {
        return fail({
          code: "INVALID_PASSWORD",
          message: "A nova senha deve ter pelo menos 6 caracteres.",
        });
      }

      await prisma.organizer.update({
        where: { id: actor.id },
        data: { passwordHash: hashPassword(newPassword) },
      });

      return { ok: true, data: { changed: true } };
    },

    async listOrganizerCampaigns(
      actorOrganizerId: string,
    ): Promise<CoreResult<OrganizerCampaignSummary[]>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      await reconcileExpiredOrdersAtomically(prisma, clock());

      const campaigns = await prisma.campaign.findMany({
        orderBy: { createdAt: "desc" },
        include: ORGANIZER_CAMPAIGN_INCLUDE,
      });

      return {
        ok: true,
        data: campaigns.map(formatOrganizerCampaignSummary),
      };
    },

    async getOrganizerCampaignById(
      actorOrganizerId: string,
      campaignId: string,
    ): Promise<CoreResult<OrganizerCampaignDetail>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      await reconcileExpiredOrdersAtomically(prisma, clock());

      const campaign = await prisma.campaign.findUnique({
        where: { id: campaignId },
        include: ORGANIZER_CAMPAIGN_INCLUDE,
      });

      if (!campaign) {
        return fail({
          code: "CAMPAIGN_NOT_FOUND",
          message: "Campanha não encontrada.",
        });
      }

      return {
        ok: true,
        data: formatOrganizerCampaignDetail(campaign),
      };
    },

    async createCampaign(
      actorOrganizerId: string,
      input: CampaignMutationInput,
    ): Promise<CoreResult<OrganizerCampaignDetail>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      const validated = validateCampaignInput(input);
      if (!validated.ok) {
        return fail(validated.error);
      }
      const data = validated.data;

      const existingSlug = await prisma.campaign.findUnique({
        where: { slug: data.slug },
        select: { id: true },
      });
      if (existingSlug) {
        return fail({
          code: "CAMPAIGN_SLUG_EXISTS",
          message: "Já existe uma Campanha utilizando este slug na URL.",
        });
      }

      try {
        const created = await prisma.campaign.create({
          data: {
            ...buildCampaignPersistenceData(data),
            images: {
              create: data.images.map((image, sortOrder) => ({
                url: image.url,
                alt: image.alt,
                sortOrder,
              })),
            },
          },
          include: ORGANIZER_CAMPAIGN_INCLUDE,
        });

        return {
          ok: true,
          data: formatOrganizerCampaignDetail(created),
        };
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return fail({
            code: "CAMPAIGN_SLUG_EXISTS",
            message: "Já existe uma Campanha utilizando este slug na URL.",
          });
        }
        throw error;
      }
    },

    async updateCampaign(
      actorOrganizerId: string,
      campaignId: string,
      input: CampaignMutationInput,
    ): Promise<CoreResult<OrganizerCampaignDetail>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      try {
        return await prisma.$transaction(async (tx) => {
          await reconcileExpiredOrdersInTx(tx, clock());

          const existing = await tx.campaign.findUnique({
            where: { id: campaignId },
            select: {
              id: true,
              totalNumbers: true,
              automaticPixAccessToken: true,
              automaticPixWebhookSecret: true,
            },
          });

          if (!existing) {
            return fail<OrganizerCampaignDetail>({
              code: "CAMPAIGN_NOT_FOUND",
              message: "Campanha não encontrada.",
            });
          }

          const validated = validateCampaignInput(input, {
            existingHasAccessToken: Boolean(existing.automaticPixAccessToken),
          });
          if (!validated.ok) {
            return fail<OrganizerCampaignDetail>(validated.error);
          }
          const data = validated.data;

          const slugConflict = await tx.campaign.findFirst({
            where: {
              slug: data.slug,
              NOT: { id: campaignId },
            },
            select: { id: true },
          });
          if (slugConflict) {
            return fail<OrganizerCampaignDetail>({
              code: "CAMPAIGN_SLUG_EXISTS",
              message: "Já existe outra Campanha utilizando este slug na URL.",
            });
          }

          const occupiedAggregate = await tx.numberAllocation.aggregate({
            where: {
              campaignId,
              order: {
                status: { in: ["RESERVED", "PAID"] },
              },
            },
            _max: { number: true },
          });

          const maxOccupiedNumber = occupiedAggregate._max.number;
          if (maxOccupiedNumber !== null && data.totalNumbers < maxOccupiedNumber) {
            const formattedMax = formatNumberLabel(maxOccupiedNumber, existing.totalNumbers);
            return fail<OrganizerCampaignDetail>({
              code: "INVALID_TOTAL_NUMBERS_REDUCTION",
              message: `Não é possível reduzir para ${data.totalNumbers} Números porque já existe Número reservado ou pago acima desse limite (maior Número ocupado: ${formattedMax}).`,
            });
          }

          const updated = await tx.campaign.update({
            where: { id: campaignId },
            data: {
              ...buildCampaignPersistenceData(data, {
                automaticPixAccessToken: existing.automaticPixAccessToken,
                automaticPixWebhookSecret: existing.automaticPixWebhookSecret,
              }),
              images: {
                deleteMany: {},
                create: data.images.map((image, sortOrder) => ({
                  url: image.url,
                  alt: image.alt,
                  sortOrder,
                })),
              },
            },
            include: ORGANIZER_CAMPAIGN_INCLUDE,
          });

          return {
            ok: true as const,
            data: formatOrganizerCampaignDetail(updated),
          };
        });
      } catch (error) {
        if (isUniqueConstraintViolation(error)) {
          return fail({
            code: "CAMPAIGN_SLUG_EXISTS",
            message: "Já existe outra Campanha utilizando este slug na URL.",
          });
        }
        throw error;
      }
    },

    async deleteCampaign(
      actorOrganizerId: string,
      campaignId: string,
    ): Promise<CoreResult<DeleteCampaignResult>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      const normalizedId = typeof campaignId === "string" ? campaignId.trim() : "";

      return prisma.$transaction(async (tx) => {
        const existing = normalizedId
          ? await tx.campaign.findUnique({
              where: { id: normalizedId },
              select: {
                id: true,
                slug: true,
                title: true,
                _count: {
                  select: { orders: true },
                },
              },
            })
          : null;

        if (!existing) {
          return fail<DeleteCampaignResult>({
            code: "CAMPAIGN_NOT_FOUND",
            message: "Campanha não encontrada.",
          });
        }

        await tx.campaign.delete({
          where: { id: existing.id },
        });

        return {
          ok: true as const,
          data: {
            deletedCampaignId: existing.id,
            slug: existing.slug,
            title: existing.title,
            deletedOrdersCount: existing._count.orders,
          },
        };
      });
    },

    async getOrganizerCampaignOrdersPanel(
      actorOrganizerId: string,
      campaignId: string,
      filter?: OrganizerCampaignOrdersFilter,
    ): Promise<CoreResult<OrganizerCampaignOrdersPanel>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      await reconcileExpiredOrdersAtomically(prisma, clock());

      const campaign = await prisma.campaign.findUnique({
        where: { id: campaignId },
        include: ORGANIZER_CAMPAIGN_INCLUDE,
      });

      if (!campaign) {
        return fail({
          code: "CAMPAIGN_NOT_FOUND",
          message: "Campanha não encontrada.",
        });
      }

      const rawOrders = await prisma.order.findMany({
        where: { campaignId: campaign.id },
        orderBy: { createdAt: "desc" },
        include: ORGANIZER_ORDER_INCLUDE,
      });

      const formattedOrders = rawOrders.map((order) =>
        formatOrganizerOrder(order, filter?.receiptBaseUrl),
      );

      let confirmedRevenueCents = 0;
      let pendingReservedCents = 0;
      let pendingWhatsappCount = 0;

      for (const order of formattedOrders) {
        if (order.status === "PAID") {
          confirmedRevenueCents += order.totalCents;
          if (order.whatsappStatus === "PENDING") {
            pendingWhatsappCount += 1;
          }
        } else if (order.status === "RESERVED") {
          pendingReservedCents += order.totalCents;
        }
      }

      const summary = formatOrganizerCampaignSummary(campaign);
      const indicators: OrganizerCampaignOrdersIndicators = {
        confirmedRevenueCents,
        pendingReservedCents,
        counters: summary.counters,
        pendingWhatsappCount,
        totalOrdersCount: formattedOrders.length,
      };

      const filteredOrders = formattedOrders.filter((order) =>
        matchesOrganizerOrderFilter(order, filter),
      );

      return {
        ok: true,
        data: {
          campaign: summary,
          indicators,
          orders: filteredOrders,
        },
      };
    },

    async getOrganizerDashboard(
      actorOrganizerId: string,
      filter?: OrganizerDashboardFilter,
    ): Promise<CoreResult<OrganizerDashboard>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      await reconcileExpiredOrdersAtomically(prisma, clock());

      const rawCampaigns = await prisma.campaign.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          slug: true,
          title: true,
          status: true,
          goalCents: true,
          totalNumbers: true,
        },
      });

      const normalizedCampaignId = filter?.campaignId?.trim() || null;
      if (
        normalizedCampaignId &&
        !rawCampaigns.some((campaign) => campaign.id === normalizedCampaignId)
      ) {
        return fail({
          code: "CAMPAIGN_NOT_FOUND",
          message: "Campanha não encontrada.",
        });
      }

      const rawOrders = await prisma.order.findMany({
        where: normalizedCampaignId ? { campaignId: normalizedCampaignId } : undefined,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          publicCode: true,
          campaignId: true,
          participantName: true,
          participantWhatsapp: true,
          paymentMethod: true,
          status: true,
          cardFeeCents: true,
          totalCents: true,
          requestedNumbersJson: true,
          createdAt: true,
          paidAt: true,
          campaign: {
            select: {
              slug: true,
              title: true,
              totalNumbers: true,
            },
          },
          allocations: {
            select: { number: true },
            orderBy: { number: "asc" },
          },
        },
      });

      const dashboard = buildOrganizerDashboardData({
        allCampaigns: rawCampaigns.map((campaign) => ({
          id: campaign.id,
          slug: campaign.slug,
          title: campaign.title,
          status: toCampaignStatus(campaign.status),
          goalCents: campaign.goalCents,
          totalNumbers: campaign.totalNumbers,
        })),
        selectedCampaignId: normalizedCampaignId,
        orders: rawOrders.map((order) => ({
          id: order.id,
          publicCode: order.publicCode,
          campaignId: order.campaignId,
          campaignSlug: order.campaign.slug,
          campaignTitle: order.campaign.title,
          campaignTotalNumbers: order.campaign.totalNumbers,
          participantName: order.participantName,
          participantWhatsapp: order.participantWhatsapp,
          paymentMethod: toPaymentMethod(order.paymentMethod),
          status: toOrderStatus(order.status),
          cardFeeCents: order.cardFeeCents,
          totalCents: order.totalCents,
          numbers:
            order.allocations.length > 0
              ? normalizeUniqueNumbers(order.allocations.map((item) => item.number))
              : parseRequestedNumbers(order.requestedNumbersJson, order.allocations),
          createdAt: order.createdAt,
          paidAt: order.paidAt,
        })),
        search: filter?.search,
        dateFrom: filter?.dateFrom,
        dateTo: filter?.dateTo,
      });

      return { ok: true, data: dashboard };
    },

    async confirmOrderPaymentManually(
      actorOrganizerId: string,
      orderId: string,
      options?: { receiptBaseUrl?: string },
    ): Promise<CoreResult<OrganizerOrderItem>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      const result = await confirmAndNotifyOrderPayment(
        { id: orderId },
        {
          confirmedByOrganizerId: actorResult.data.id,
          receiptBaseUrl: options?.receiptBaseUrl,
        },
      );
      if (!result.ok) {
        return result;
      }

      const updated = await prisma.order.findUniqueOrThrow({
        where: { id: result.data.orderId },
        include: ORGANIZER_ORDER_INCLUDE,
      });

      return {
        ok: true,
        data: formatOrganizerOrder(updated, options?.receiptBaseUrl),
      };
    },

    async cancelOrderReservation(
      actorOrganizerId: string,
      orderId: string,
    ): Promise<CoreResult<OrganizerOrderItem>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      const normalizedId = typeof orderId === "string" ? orderId.trim() : "";

      return prisma.$transaction(async (tx) => {
        const now = clock();
        await reconcileExpiredOrdersInTx(tx, now);

        const existing = normalizedId
          ? await tx.order.findUnique({
              where: { id: normalizedId },
              include: ORGANIZER_ORDER_INCLUDE,
            })
          : null;

        if (!existing) {
          return fail<OrganizerOrderItem>({
            code: "ORDER_NOT_FOUND",
            message: "Pedido não encontrado.",
          });
        }

        if (existing.status === "CANCELLED") {
          return {
            ok: true as const,
            data: formatOrganizerOrder(existing),
          };
        }

        if (existing.status !== "RESERVED") {
          return fail<OrganizerOrderItem>({
            code: "ORDER_NOT_CANCELLABLE",
            message: "Apenas Reservas pendentes podem ser canceladas.",
          });
        }

        await tx.numberAllocation.deleteMany({
          where: { orderId: existing.id },
        });

        const cancelled = await tx.order.update({
          where: { id: existing.id },
          data: {
            status: "CANCELLED",
            updatedAt: now,
          },
          include: ORGANIZER_ORDER_INCLUDE,
        });

        return {
          ok: true as const,
          data: formatOrganizerOrder(cancelled),
        };
      });
    },

    async deleteOrder(
      actorOrganizerId: string,
      orderId: string,
    ): Promise<CoreResult<DeleteOrderResult>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      const normalizedId = typeof orderId === "string" ? orderId.trim() : "";

      return prisma.$transaction(async (tx) => {
        const existing = normalizedId
          ? await tx.order.findUnique({
              where: { id: normalizedId },
              select: {
                id: true,
                publicCode: true,
                campaignId: true,
                allocations: {
                  select: { id: true },
                },
                campaign: {
                  select: {
                    id: true,
                    winnerOrderPublicCode: true,
                  },
                },
              },
            })
          : null;

        if (!existing) {
          return fail<DeleteOrderResult>({
            code: "ORDER_NOT_FOUND",
            message: "Pedido não encontrado.",
          });
        }

        if (existing.campaign.winnerOrderPublicCode === existing.publicCode) {
          await tx.campaign.update({
            where: { id: existing.campaignId },
            data: {
              winnerNumber: null,
              winnerParticipantName: null,
              winnerOrderPublicCode: null,
              winnerNumberWasPaid: null,
              winnerDrawMethod: null,
              winnerDrawnAt: null,
              winnerDrawnByOrganizerId: null,
              winnerAuditNote: null,
              winnerAuditJson: null,
            },
          });
        }

        await tx.order.delete({
          where: { id: existing.id },
        });

        return {
          ok: true as const,
          data: {
            deletedOrderId: existing.id,
            publicCode: existing.publicCode,
            campaignId: existing.campaignId,
            releasedNumbersCount: existing.allocations.length,
          },
        };
      });
    },

    async sendOrderWhatsappConfirmation(
      actorOrganizerId: string,
      orderId: string,
      options?: { receiptBaseUrl?: string },
    ): Promise<CoreResult<WhatsappConfirmationResult>> {
      const updated = await setOrderWhatsappStatus(
        actorOrganizerId,
        orderId,
        "SENT",
        options,
      );
      if (!updated.ok) {
        return updated;
      }

      const whatsappUrl = updated.data.whatsappConfirmationUrl ?? "";
      const whatsappMessage = updated.data.whatsappConfirmationMessage ?? "";

      return {
        ok: true,
        data: {
          order: updated.data,
          whatsappUrl,
          whatsappMessage,
        },
      };
    },

    setOrderWhatsappStatus,

    async exportPaidNumbersCsv(
      actorOrganizerId: string,
      campaignId: string,
    ): Promise<CoreResult<PaidNumbersCsvExport>> {
      const actorResult = await requireActorOrganizer(actorOrganizerId);
      if (!actorResult.ok) {
        return actorResult;
      }

      const normalizedCampaignId = typeof campaignId === "string" ? campaignId.trim() : "";
      const now = clock();
      await reconcileExpiredOrdersAtomically(prisma, now);

      const campaign = normalizedCampaignId
        ? await prisma.campaign.findUnique({
            where: { id: normalizedCampaignId },
            select: { id: true, slug: true, totalNumbers: true },
          })
        : null;

      if (!campaign) {
        return fail({
          code: "CAMPAIGN_NOT_FOUND",
          message: "Campanha não encontrada.",
        });
      }

      const paidAllocations = await prisma.numberAllocation.findMany({
        where: {
          campaignId: campaign.id,
          order: { status: "PAID" },
        },
        orderBy: { number: "asc" },
        select: {
          number: true,
          order: {
            select: {
              publicCode: true,
              participantName: true,
              participantWhatsapp: true,
              participantEmail: true,
              paymentMethod: true,
              paidAt: true,
            },
          },
        },
      });

      const content = buildPaidNumbersCsv(
        paidAllocations.map((allocation) => ({
          numberLabel: formatNumberLabel(allocation.number, campaign.totalNumbers),
          participantName: allocation.order.participantName,
          participantWhatsapp: allocation.order.participantWhatsapp,
          participantEmail: allocation.order.participantEmail,
          paymentMethod: toPaymentMethod(allocation.order.paymentMethod),
          paidAt: allocation.order.paidAt,
          orderPublicCode: allocation.order.publicCode,
        })),
      );

      return {
        ok: true,
        data: {
          filename: `numeros-pagos-${campaign.slug}.csv`,
          content,
          paidNumbersCount: paidAllocations.length,
          generatedAt: now.toISOString(),
        },
      };
    },

    async registerManualCampaignWinner(
      actorOrganizerId: string,
      campaignId: string,
      input: RegisterManualWinnerInput,
    ): Promise<CoreResult<CampaignWinnerResult>> {
      const rawNote = typeof input.note === "string" ? input.note.trim() : "";
      const note = rawNote ? rawNote.slice(0, 300) : null;

      return persistCampaignWinnerForOrganizer(
        actorOrganizerId,
        campaignId,
        input.closeCampaign,
        async ({ tx, now, actor, campaign }) => {
          if (
            !Number.isInteger(input.number) ||
            input.number < 1 ||
            input.number > campaign.totalNumbers
          ) {
            return fail({
              code: "INVALID_WINNER_NUMBER",
              message: `Informe um Número inteiro entre 1 e ${campaign.totalNumbers}.`,
            });
          }

          const allocation = await tx.numberAllocation.findFirst({
            where: {
              campaignId: campaign.id,
              number: input.number,
              order: {
                status: { in: ["RESERVED", "PAID"] },
              },
            },
            select: {
              order: {
                select: {
                  publicCode: true,
                  participantName: true,
                  status: true,
                },
              },
            },
          });

          const numberStatus: NumberStatus = allocation
            ? allocation.order.status === "PAID"
              ? "PAID"
              : "RESERVED"
            : "AVAILABLE";
          const numberWasPaid = numberStatus === "PAID";

          return {
            ok: true as const,
            data: {
              number: input.number,
              participantName: allocation ? allocation.order.participantName : null,
              orderPublicCode: allocation ? allocation.order.publicCode : null,
              numberWasPaid,
              drawMethod: "MANUAL" as const,
              note,
              audit: {
                method: "MANUAL",
                drawnAt: now.toISOString(),
                organizerId: actor.id,
                organizerName: actor.name,
                numberWasPaid,
                numberStatusAtRegistration: numberStatus,
                note,
                eligiblePaidCount: null,
                selectedIndex: null,
                poolHash: null,
              },
            },
          };
        },
      );
    },

    async drawRandomCampaignWinner(
      actorOrganizerId: string,
      campaignId: string,
      input?: DrawRandomWinnerInput,
    ): Promise<CoreResult<CampaignWinnerResult>> {
      return persistCampaignWinnerForOrganizer(
        actorOrganizerId,
        campaignId,
        input?.closeCampaign,
        async ({ tx, now, actor, campaign }) => {
          const paidAllocations = await tx.numberAllocation.findMany({
            where: {
              campaignId: campaign.id,
              order: { status: "PAID" },
            },
            orderBy: { number: "asc" },
            select: {
              number: true,
              order: {
                select: {
                  publicCode: true,
                  participantName: true,
                },
              },
            },
          });

          if (paidAllocations.length === 0) {
            return fail({
              code: "NO_PAID_NUMBERS_FOR_DRAW",
              message:
                "Não é possível realizar o sorteio porque ainda não há nenhum Número Pago nesta Campanha.",
            });
          }

          const rawIndex = hasCustomRandom
            ? Math.floor(random() * paidAllocations.length)
            : randomInt(0, paidAllocations.length);
          const selectedIndex = Math.max(0, Math.min(paidAllocations.length - 1, rawIndex));
          const chosen = paidAllocations[selectedIndex];
          const poolHash = createHash("sha256")
            .update(paidAllocations.map((item) => item.number).join(","))
            .digest("hex");

          return {
            ok: true as const,
            data: {
              number: chosen.number,
              participantName: chosen.order.participantName,
              orderPublicCode: chosen.order.publicCode,
              numberWasPaid: true,
              drawMethod: "RANDOM" as const,
              note: null,
              audit: {
                method: "RANDOM",
                drawnAt: now.toISOString(),
                organizerId: actor.id,
                organizerName: actor.name,
                numberWasPaid: true,
                numberStatusAtRegistration: "PAID",
                note: null,
                eligiblePaidCount: paidAllocations.length,
                selectedIndex,
                poolHash,
              },
            },
          };
        },
      );
    },
  };

  async function persistCampaignWinnerForOrganizer(
    actorOrganizerId: string,
    campaignId: string,
    closeCampaign: boolean | undefined,
    resolveSelection: (params: {
      tx: Prisma.TransactionClient;
      now: Date;
      actor: OrganizerAccount;
      campaign: { id: string; slug: string; status: string; totalNumbers: number };
    }) => Promise<
      CoreResult<{
        number: number;
        participantName: string | null;
        orderPublicCode: string | null;
        numberWasPaid: boolean;
        drawMethod: WinnerDrawMethod;
        note: string | null;
        audit: CampaignDrawAudit;
      }>
    >,
  ): Promise<CoreResult<CampaignWinnerResult>> {
    const actorResult = await requireActorOrganizer(actorOrganizerId);
    if (!actorResult.ok) {
      return actorResult;
    }

    const normalizedCampaignId = typeof campaignId === "string" ? campaignId.trim() : "";
    const shouldClose = closeCampaign !== false;

    return prisma.$transaction(async (tx) => {
      const now = clock();
      await reconcileExpiredOrdersInTx(tx, now);

      const campaign = normalizedCampaignId
        ? await tx.campaign.findUnique({
            where: { id: normalizedCampaignId },
            select: {
              id: true,
              slug: true,
              status: true,
              totalNumbers: true,
            },
          })
        : null;

      if (!campaign) {
        return fail<CampaignWinnerResult>({
          code: "CAMPAIGN_NOT_FOUND",
          message: "Campanha não encontrada.",
        });
      }

      const selectionResult = await resolveSelection({
        tx,
        now,
        actor: actorResult.data,
        campaign,
      });
      if (!selectionResult.ok) {
        return selectionResult;
      }

      const selected = selectionResult.data;
      const updated = await tx.campaign.update({
        where: { id: campaign.id },
        data: {
          status: shouldClose ? "CLOSED" : campaign.status,
          winnerNumber: selected.number,
          winnerParticipantName: selected.participantName,
          winnerOrderPublicCode: selected.orderPublicCode,
          winnerNumberWasPaid: selected.numberWasPaid,
          winnerDrawMethod: selected.drawMethod,
          winnerDrawnAt: now,
          winnerDrawnByOrganizerId: actorResult.data.id,
          winnerAuditNote: selected.note,
          winnerAuditJson: JSON.stringify(selected.audit),
          updatedAt: now,
        },
        select: {
          id: true,
          slug: true,
          status: true,
          totalNumbers: true,
          winnerNumber: true,
          winnerParticipantName: true,
          winnerOrderPublicCode: true,
          winnerNumberWasPaid: true,
          winnerDrawMethod: true,
          winnerDrawnAt: true,
          winnerDrawnByOrganizerId: true,
          winnerAuditNote: true,
          winnerAuditJson: true,
          winnerDrawnByOrganizer: {
            select: { id: true, name: true },
          },
        },
      });

      const winner = formatOrganizerCampaignWinner(updated);
      if (!winner) {
        throw new Error("Falha ao formatar ganhador registrado.");
      }

      return {
        ok: true as const,
        data: {
          campaignId: updated.id,
          campaignSlug: updated.slug,
          campaignStatus: toCampaignStatus(updated.status),
          winner,
        },
      };
    });
  }
}
