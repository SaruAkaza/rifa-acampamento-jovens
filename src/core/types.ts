import type { PrismaClient } from "@prisma/client";

export type CampaignStatus = "DRAFT" | "ACTIVE" | "CLOSED";
export type NumberStatus = "AVAILABLE" | "RESERVED" | "PAID";
export type PixMode = "STATIC" | "AUTOMATIC";
export type PixGatewayProvider = "MERCADO_PAGO" | "SIMULATOR";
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

export interface OrganizerAccount {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AuthenticateOrganizerInput {
  email: string;
  password: string;
}

export interface CreateOrganizerInput {
  name: string;
  email: string;
  password: string;
}

export interface CampaignImageInput {
  url: string;
  alt: string;
}

export interface AdminCampaignSummary {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  status: CampaignStatus;
  totalNumbers: number;
  unitPriceCents: number;
  maxNumbersPerOrder: number;
  reservationExpirationMinutes: number;
  pixMode: PixMode;
  acceptsCash: boolean;
  coverImage: PublicCampaignImage | null;
  counters: CampaignCounters;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCampaignDetail {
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
  pixKey: string | null;
  pixReceiverName: string | null;
  pixReceiverCity: string | null;
  pixGatewayProvider: PixGatewayProvider | null;
  hasPixGatewayAccessToken: boolean;
  hasPixGatewayWebhookSecret: boolean;
  images: PublicCampaignImage[];
  counters: CampaignCounters;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignMutationInput {
  title: string;
  slug: string;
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
  pixKey?: string | null;
  pixReceiverName?: string | null;
  pixReceiverCity?: string | null;
  pixGatewayProvider?: PixGatewayProvider | null;
  pixGatewayAccessToken?: string | null;
  pixGatewayWebhookSecret?: string | null;
  images: CampaignImageInput[];
}

export type CreateCampaignInput = CampaignMutationInput;
export type UpdateCampaignInput = CampaignMutationInput;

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
  | "PIX_NOT_CONFIGURED"
  | "UNAUTHORIZED"
  | "INVALID_CREDENTIALS"
  | "INVALID_ORGANIZER_NAME"
  | "INVALID_PASSWORD"
  | "ORGANIZER_EMAIL_EXISTS"
  | "INVALID_CAMPAIGN_DATA"
  | "INVALID_CAMPAIGN_SLUG"
  | "CAMPAIGN_SLUG_EXISTS"
  | "INVALID_CAMPAIGN_IMAGE"
  | "INVALID_PIX_CONFIG"
  | "INVALID_TOTAL_NUMBERS_REDUCTION";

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
  authenticateOrganizer(input: AuthenticateOrganizerInput): Promise<CoreResult<OrganizerAccount>>;
  getOrganizerById(organizerId: string): Promise<OrganizerAccount | null>;
  listOrganizers(actorOrganizerId: string): Promise<CoreResult<OrganizerAccount[]>>;
  createOrganizer(
    actorOrganizerId: string,
    input: CreateOrganizerInput,
  ): Promise<CoreResult<OrganizerAccount>>;
  listAdminCampaigns(actorOrganizerId: string): Promise<CoreResult<AdminCampaignSummary[]>>;
  getAdminCampaignById(
    actorOrganizerId: string,
    campaignId: string,
  ): Promise<CoreResult<AdminCampaignDetail>>;
  createCampaign(
    actorOrganizerId: string,
    input: CreateCampaignInput,
  ): Promise<CoreResult<AdminCampaignDetail>>;
  updateCampaign(
    actorOrganizerId: string,
    campaignId: string,
    input: UpdateCampaignInput,
  ): Promise<CoreResult<AdminCampaignDetail>>;
}
