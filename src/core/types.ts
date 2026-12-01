import type { PrismaClient } from "@prisma/client";

export type CampaignStatus = "DRAFT" | "ACTIVE" | "CLOSED";
export type NumberStatus = "AVAILABLE" | "RESERVED" | "PAID";
export type PixMode = "STATIC" | "AUTOMATIC";
export type PaymentMethod = "PIX" | "CASH";
export type OrderStatus = "RESERVED" | "PAID" | "EXPIRED" | "CANCELLED";

export interface PublicCampaignImage {
  id: string;
  url: string;
  alt: string;
  sortOrder: number;
}

export interface CampaignCounters {
  total: number;
  available: number;
  reserved: number;
  paid: number;
}

export interface PublicCampaignSummary {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  status: CampaignStatus;
  totalNumbers: number;
  unitPriceCents: number;
  maxNumbersPerOrder: number;
  coverImage: PublicCampaignImage | null;
  counters: CampaignCounters;
}

export interface PublicCampaignNumber {
  number: number;
  label: string;
  status: NumberStatus;
  participantName: string | null;
}

export interface PublicCampaignDetail {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  prizeDescription: string;
  drawRule: string;
  status: CampaignStatus;
  totalNumbers: number;
  unitPriceCents: number;
  maxNumbersPerOrder: number;
  reservationExpirationMinutes: number;
  pixMode: PixMode;
  acceptsCash: boolean;
  images: PublicCampaignImage[];
  counters: CampaignCounters;
  numbers: PublicCampaignNumber[];
}

export interface SelectedNumberItem {
  number: number;
  label: string;
}

export interface SelectionSummary {
  campaignId: string;
  campaignSlug: string;
  unitPriceCents: number;
  maxNumbersPerOrder: number;
  quantity: number;
  totalCents: number;
  selectedNumbers: SelectedNumberItem[];
}

export interface PreviewSelectionInput {
  campaignSlug: string;
  selectedNumbers: number[];
}

export interface QuickPickInput {
  campaignSlug: string;
  quantity: number;
  alreadySelectedNumbers?: number[];
}

export interface QuickPickResult extends SelectionSummary {
  pickedNumbers: SelectedNumberItem[];
}

export interface CreateOrderInput {
  campaignSlug: string;
  numbers: number[];
  participantName: string;
  participantWhatsapp: string;
  participantEmail?: string | null;
  paymentMethod: PaymentMethod;
}

export interface PublicOrderDetail {
  publicCode: string;
  campaignSlug: string;
  campaignTitle: string;
  campaignSubtitle: string;
  participantName: string;
  paymentMethod: PaymentMethod;
  pixMode: PixMode;
  status: OrderStatus;
  unitPriceCents: number;
  quantity: number;
  totalCents: number;
  numbers: SelectedNumberItem[];
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  pixCopyPaste: string | null;
  pixQrCodeDataUrl: string | null;
}

export interface ExpireReservationsResult {
  expiredCount: number;
}

export type CoreErrorCode =
  | "CAMPAIGN_NOT_FOUND"
  | "CAMPAIGN_NOT_ACTIVE"
  | "INVALID_NUMBERS"
  | "INVALID_QUANTITY"
  | "ORDER_LIMIT_EXCEEDED"
  | "NUMBERS_UNAVAILABLE"
  | "INSUFFICIENT_AVAILABLE_NUMBERS"
  | "INVALID_PARTICIPANT_NAME"
  | "INVALID_WHATSAPP"
  | "INVALID_EMAIL"
  | "INVALID_PAYMENT_METHOD"
  | "PAYMENT_METHOD_NOT_AVAILABLE"
  | "PIX_NOT_CONFIGURED";

export interface CoreError {
  code: CoreErrorCode;
  message: string;
  unavailableNumbers?: number[];
}

export type CoreResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: CoreError };

export interface SeedResult {
  organizerCreated: boolean;
  campaignCreated: boolean;
  organizerEmail: string;
  campaignSlug: string;
}

export interface CoreDependencies {
  prisma: PrismaClient;
  random?: () => number;
  clock?: () => Date;
}

export interface Core {
  seedInitialData(): Promise<SeedResult>;
  listActiveCampaigns(): Promise<PublicCampaignSummary[]>;
  getPublicCampaignBySlug(slug: string): Promise<PublicCampaignDetail | null>;
  previewSelection(input: PreviewSelectionInput): Promise<CoreResult<SelectionSummary>>;
  quickPickNumbers(input: QuickPickInput): Promise<CoreResult<QuickPickResult>>;
  createOrder(input: CreateOrderInput): Promise<CoreResult<PublicOrderDetail>>;
  getPublicOrderByCode(publicCode: string): Promise<PublicOrderDetail | null>;
  expireOverdueReservations(): Promise<ExpireReservationsResult>;
}
