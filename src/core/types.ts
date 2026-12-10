import type { PrismaClient } from "@prisma/client";

export type CampaignStatus = "DRAFT" | "ACTIVE" | "CLOSED";
export type NumberStatus = "AVAILABLE" | "RESERVED" | "PAID";
export type PixMode = "STATIC" | "AUTOMATIC";
export type AutomaticPixProvider = "MERCADO_PAGO";
export type PaymentMethod = "PIX" | "CARD" | "CASH";
export type OrderStatus = "RESERVED" | "PAID" | "EXPIRED" | "CANCELLED";
export type WhatsappDeliveryStatus = "PENDING" | "SENT";
export type WinnerDrawMethod = "MANUAL" | "RANDOM";
export type OrganizationRole = "ORG_MASTER" | "ORG_VIEWER";
export type CampaignRole = "EDITOR";

export interface PublicOrganizationSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  logoUrl: string | null;
  primaryColor: string | null;
}

export interface PublicOrganizationWithCampaigns extends PublicOrganizationSummary {
  campaigns: PublicCampaignSummary[];
}

export interface OrganizerOrganizationMembership {
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  role: OrganizationRole;
}

export interface OrganizationMemberItem {
  id: string;
  organizerId: string;
  name: string;
  email: string;
  isSuperAdmin: boolean;
  role: OrganizationRole;
  createdAt: string;
}

export interface OrganizationDetail {
  id: string;
  slug: string;
  name: string;
  description: string;
  logoUrl: string | null;
  primaryColor: string | null;
  planName: string;
  maxActiveCampaigns: number | null;
  isActive: boolean;
  campaignsCount: number;
  membersCount: number;
  createdAt: string;
  updatedAt: string;
  members: OrganizationMemberItem[];
}

export interface OrganizationMutationInput {
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  planName?: string | null;
  maxActiveCampaigns?: number | null;
  isActive?: boolean;
  masterOrganizerId?: string | null;
}

export interface CampaignMemberItem {
  id: string;
  organizerId: string;
  name: string;
  email: string;
  role: CampaignRole;
  createdAt: string;
}

export interface PublicCampaignWinner {
  number: number;
  label: string;
  participantName: string | null;
  drawMethod: WinnerDrawMethod;
  drawnAt: string;
  numberWasPaid: boolean;
}

export interface CampaignDrawAudit {
  method: WinnerDrawMethod;
  drawnAt: string;
  organizerId: string | null;
  organizerName: string | null;
  numberWasPaid: boolean;
  numberStatusAtRegistration: NumberStatus;
  note: string | null;
  eligiblePaidCount: number | null;
  selectedIndex: number | null;
  poolHash: string | null;
}

export interface OrganizerCampaignWinner extends PublicCampaignWinner {
  orderPublicCode: string | null;
  drawnByOrganizerName: string | null;
  audit: CampaignDrawAudit;
  warning: string | null;
}

export interface PaidNumbersCsvExport {
  filename: string;
  content: string;
  paidNumbersCount: number;
  generatedAt: string;
}

export interface RegisterManualWinnerInput {
  number: number;
  closeCampaign?: boolean;
  note?: string | null;
}

export interface DrawRandomWinnerInput {
  closeCampaign?: boolean;
}

export interface CampaignWinnerResult {
  campaignId: string;
  campaignSlug: string;
  campaignStatus: CampaignStatus;
  winner: OrganizerCampaignWinner;
}

export interface CampaignComboItem {
  id: string;
  quantity: number;
  totalPriceCents: number;
}

export interface CampaignComboInput {
  quantity: number;
  totalPriceCents: number;
}

export interface CampaignSellerItem {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  paidOrdersCount: number;
  paidNumbersCount: number;
  paidRevenueCents: number;
  createdAt: string;
}

export interface PublicCampaignSellerRankingItem {
  name: string;
  code: string;
  paidNumbersCount: number;
}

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
  organization: PublicOrganizationSummary | null;
  coverImage: PublicCampaignImage | null;
  counters: CampaignCounters;
  winner: PublicCampaignWinner | null;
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
  coverImageUrl: string | null;
  status: CampaignStatus;
  totalNumbers: number;
  unitPriceCents: number;
  maxNumbersPerOrder: number;
  reservationExpirationMinutes: number;
  pixMode: PixMode;
  acceptsCash: boolean;
  acceptsCard: boolean;
  cardFeeBasisPoints: number;
  cardMaxInstallments: number;
  showSellerRanking: boolean;
  allowSellerSelfRegistration: boolean;
  combos: CampaignComboItem[];
  sellerRanking: PublicCampaignSellerRankingItem[];
  organization: PublicOrganizationSummary | null;
  images: PublicCampaignImage[];
  counters: CampaignCounters;
  numbers: PublicCampaignNumber[];
  winner: PublicCampaignWinner | null;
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
  regularTotalCents: number;
  discountCents: number;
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
  sellerCode?: string | null;
  returnBaseUrl?: string | null;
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
  subtotalCents: number;
  cardFeeCents: number;
  totalCents: number;
  cardMaxInstallments: number;
  numbers: SelectedNumberItem[];
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  pixCopyPaste: string | null;
  pixQrCodeDataUrl: string | null;
  checkoutUrl: string | null;
  receipt: OrderReceipt | null;
}

export interface OrderReceipt {
  publicCode: string;
  participantName: string;
  campaignTitle: string;
  numbers: string[];
  totalCents: number;
  paidAt: string;
  shareText: string;
}

export type CoreEnvironment = "production" | "development" | "test";

export interface ListOrdersByWhatsappInput {
  whatsapp: string;
  campaignSlug?: string | null;
}

export interface ExpireReservationsResult {
  expiredCount: number;
}

export interface OrganizerAccount {
  id: string;
  name: string;
  email: string;
  isSuperAdmin: boolean;
  organizations: OrganizerOrganizationMembership[];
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
  organizationId?: string | null;
  organizationRole?: OrganizationRole;
  isSuperAdmin?: boolean;
}

export interface ChangeOrganizerPasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface CampaignImageInput {
  url: string;
  alt: string;
}

export interface OrganizerCampaignSummary {
  id: string;
  organizationId: string | null;
  organization: PublicOrganizationSummary | null;
  canEdit: boolean;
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
  acceptsCard: boolean;
  cardFeeBasisPoints: number;
  cardMaxInstallments: number;
  goalCents: number | null;
  coverImage: PublicCampaignImage | null;
  counters: CampaignCounters;
  winner: OrganizerCampaignWinner | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizerCampaignDetail {
  id: string;
  organizationId: string | null;
  organization: PublicOrganizationSummary | null;
  canEdit: boolean;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  prizeDescription: string;
  drawRule: string;
  coverImageUrl: string | null;
  status: CampaignStatus;
  totalNumbers: number;
  unitPriceCents: number;
  maxNumbersPerOrder: number;
  reservationExpirationMinutes: number;
  pixMode: PixMode;
  acceptsCash: boolean;
  acceptsCard: boolean;
  cardFeeBasisPoints: number;
  cardMaxInstallments: number;
  goalCents: number | null;
  showSellerRanking: boolean;
  allowSellerSelfRegistration: boolean;
  combos: CampaignComboItem[];
  pixKey: string | null;
  pixReceiverName: string | null;
  pixReceiverCity: string | null;
  automaticPixProvider: AutomaticPixProvider | null;
  hasAutomaticPixAccessToken: boolean;
  hasAutomaticPixWebhookSecret: boolean;
  images: PublicCampaignImage[];
  counters: CampaignCounters;
  winner: OrganizerCampaignWinner | null;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignMutationInput {
  organizationId?: string | null;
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
  acceptsCard?: boolean;
  cardFeeBasisPoints?: number;
  cardMaxInstallments?: number;
  goalCents?: number | null;
  showSellerRanking?: boolean;
  allowSellerSelfRegistration?: boolean;
  combos?: CampaignComboInput[];
  coverImageUrl?: string | null;
  pixKey?: string | null;
  pixReceiverName?: string | null;
  pixReceiverCity?: string | null;
  automaticPixProvider?: AutomaticPixProvider | null;
  automaticPixAccessToken?: string | null;
  automaticPixWebhookSecret?: string | null;
  clearAutomaticPixWebhookSecret?: boolean;
  images: CampaignImageInput[];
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
  | "PIX_NOT_CONFIGURED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID_CREDENTIALS"
  | "INVALID_ORGANIZER_NAME"
  | "INVALID_PASSWORD"
  | "ORGANIZER_EMAIL_EXISTS"
  | "ORGANIZER_NOT_FOUND"
  | "ORGANIZATION_NOT_FOUND"
  | "ORGANIZATION_SLUG_EXISTS"
  | "ORGANIZATION_CAMPAIGN_LIMIT_REACHED"
  | "INVALID_ORGANIZATION_DATA"
  | "INVALID_ORGANIZATION_SLUG"
  | "INVALID_ROLE"
  | "INVALID_CAMPAIGN_DATA"
  | "INVALID_CAMPAIGN_SLUG"
  | "CAMPAIGN_SLUG_EXISTS"
  | "INVALID_CAMPAIGN_IMAGE"
  | "INVALID_CAMPAIGN_COMBO"
  | "INVALID_SELLER_DATA"
  | "SELLER_CODE_EXISTS"
  | "SELLER_NOT_FOUND"
  | "INVALID_PIX_CONFIG"
  | "INVALID_TOTAL_NUMBERS_REDUCTION"
  | "ORDER_NOT_FOUND"
  | "ORDER_NOT_PAYABLE"
  | "SIMULATOR_DISABLED"
  | "PIX_GATEWAY_ERROR"
  | "CARD_NOT_CONFIGURED"
  | "CARD_GATEWAY_ERROR"
  | "INVALID_WEBHOOK"
  | "PAYMENT_AMOUNT_MISMATCH"
  | "PAYMENT_CONFLICT"
  | "ORDER_NOT_CANCELLABLE"
  | "ORDER_NOT_PAID"
  | "INVALID_WHATSAPP_STATUS"
  | "INVALID_WINNER_NUMBER"
  | "NO_PAID_NUMBERS_FOR_DRAW";

export interface CoreError {
  code: CoreErrorCode;
  message: string;
  unavailableNumbers?: number[];
}

export type CoreResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: CoreError };

export interface SeedResult {
  organizationCreated: boolean;
  organizationSlug: string;
  organizerCreated: boolean;
  campaignCreated: boolean;
  organizerEmail: string;
  campaignSlug: string;
}

export interface CoreDependencies {
  prisma: PrismaClient;
  random?: () => number;
  clock?: () => Date;
  /** Ambiente de execução; o Simulador Local fica bloqueado em `production`. */
  environment?: CoreEnvironment;
  /** Adaptador de Notificação por E-mail (Preview Local ou provedor de produção). */
  mailer?: EmailNotifier;
  /** Adaptador opcional de envio automático por WhatsApp (ex.: Evolution API). */
  whatsappNotifier?: WhatsappNotifier;
  /** URL pública base usada em links de Comprovante quando fora de contexto HTTP. */
  appUrl?: string;
  /** Adaptador de Gateway Pix usado pelas Campanhas em `Pix Automático`. */
  pixGateway?: PixGateway;
  logger?: CoreLogger;
}

export interface AutomaticPixCredentials {
  provider: AutomaticPixProvider;
  accessToken: string;
  webhookSecret: string | null;
}

export interface CreatePixChargeInput {
  credentials: AutomaticPixCredentials;
  campaignSlug: string;
  publicCode: string;
  description: string;
  amountCents: number;
  payerName: string;
  payerEmail: string | null;
  expiresAt: Date;
}

export interface PixCharge {
  gatewayPaymentId: string;
  copyPaste: string;
}

export interface CreateCardCheckoutInput {
  credentials: AutomaticPixCredentials;
  campaignSlug: string;
  campaignTitle: string;
  publicCode: string;
  description: string;
  amountCents: number;
  maxInstallments: number;
  payerName: string;
  payerEmail: string | null;
  expiresAt: Date;
  returnBaseUrl?: string | null;
}

export interface CardCheckoutPreference {
  preferenceId: string;
  checkoutUrl: string;
}

/** Notificação HTTP recebida do gateway, repassada sem interpretação pela camada web. */
export interface PixWebhookRequest {
  headers: Record<string, string | undefined>;
  query: Record<string, string | undefined>;
  body: unknown;
}

export type PixGatewayPaymentStatus = "APPROVED" | "PENDING" | "REJECTED";

export type PixNotificationResolution =
  | { kind: "INVALID" }
  | { kind: "IGNORED" }
  | {
      kind: "PAYMENT";
      gatewayPaymentId: string;
      status: PixGatewayPaymentStatus;
      amountCents: number;
      externalReference: string | null;
    };

export interface PixGateway {
  createCharge(input: CreatePixChargeInput): Promise<PixCharge>;
  createCardCheckout?(input: CreateCardCheckoutInput): Promise<CardCheckoutPreference>;
  /** Valida a autenticidade da notificação e consulta o status real do pagamento no gateway. */
  resolveNotification(input: {
    credentials: AutomaticPixCredentials;
    request: PixWebhookRequest;
  }): Promise<PixNotificationResolution>;
}

export interface HandlePixWebhookInput {
  campaignSlug: string;
  request: PixWebhookRequest;
}

export interface PixWebhookResult {
  outcome: "CONFIRMED" | "ALREADY_PAID" | "IGNORED";
  publicCode: string | null;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailNotifier {
  send(message: EmailMessage): Promise<void>;
}

export interface WhatsappMessage {
  to: string;
  text: string;
}

export interface WhatsappNotifier {
  send(message: WhatsappMessage): Promise<void>;
}

export interface CoreLogger {
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface OrganizerCampaignOrdersIndicators {
  confirmedRevenueCents: number;
  pendingReservedCents: number;
  counters: CampaignCounters;
  pendingWhatsappCount: number;
  totalOrdersCount: number;
}

export interface OrganizerOrderItem {
  id: string;
  publicCode: string;
  campaignId: string;
  campaignSlug: string;
  campaignTitle: string;
  participantName: string;
  participantWhatsapp: string;
  participantEmail: string | null;
  paymentMethod: PaymentMethod;
  cardFeeCents: number;
  totalCents: number;
  quantity: number;
  status: OrderStatus;
  numbers: SelectedNumberItem[];
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  seller: { id: string; name: string; code: string } | null;
  confirmedByOrganizer: { id: string; name: string } | null;
  whatsappStatus: WhatsappDeliveryStatus;
  whatsappSentAt: string | null;
  whatsappConfirmationUrl: string | null;
  whatsappConfirmationMessage: string | null;
}

export interface OrganizerCampaignOrdersFilter {
  search?: string;
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  whatsappStatus?: WhatsappDeliveryStatus;
  receiptBaseUrl?: string;
}

export interface OrganizerCampaignOrdersPanel {
  campaign: OrganizerCampaignSummary;
  indicators: OrganizerCampaignOrdersIndicators;
  orders: OrganizerOrderItem[];
  sellers: CampaignSellerItem[];
}

export interface WhatsappConfirmationResult {
  order: OrganizerOrderItem;
  whatsappUrl: string;
  whatsappMessage: string;
}

export interface OrganizerDashboardFilter {
  campaignId?: string | null;
  search?: string;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface OrganizerDashboardCampaignOption {
  id: string;
  slug: string;
  title: string;
  status: CampaignStatus;
  goalCents: number | null;
  totalNumbers: number;
}

export interface OrganizerDashboardKpis {
  confirmedGrossCents: number;
  confirmedNetCents: number;
  confirmedCardFeeCents: number;
  pendingReservedCents: number;
  pendingReservedOrdersCount: number;
  paidOrdersCount: number;
  expiredOrdersCount: number;
  cancelledOrdersCount: number;
  paidNumbersCount: number;
  reservedNumbersCount: number;
  totalNumbersCapacity: number;
  averageTicketCents: number;
  conversionRatePercent: number | null;
  goalCents: number | null;
  goalAchievedCents: number;
  goalProgressPercent: number | null;
  uniqueSupportersCount: number;
}

export interface OrganizerDashboardDailyPoint {
  date: string;
  label: string;
  revenueCents: number;
  netRevenueCents: number;
  cardFeeCents: number;
  ordersCount: number;
  numbersCount: number;
}

export interface OrganizerDashboardPaymentMethodItem {
  method: PaymentMethod;
  ordersCount: number;
  numbersCount: number;
  totalCents: number;
  netCents: number;
  cardFeeCents: number;
  sharePercent: number;
}

export interface OrganizerDashboardSupporterItem {
  participantWhatsapp: string;
  participantName: string;
  ordersCount: number;
  numbersCount: number;
  totalPaidCents: number;
  netPaidCents: number;
  campaignsCount: number;
  lastPaidAt: string;
}

export interface OrganizerDashboardPaidOrderItem {
  id: string;
  publicCode: string;
  campaignId: string;
  campaignSlug: string;
  campaignTitle: string;
  participantName: string;
  participantWhatsapp: string;
  paymentMethod: PaymentMethod;
  numbers: SelectedNumberItem[];
  quantity: number;
  subtotalCents: number;
  cardFeeCents: number;
  totalCents: number;
  paidAt: string;
}

export interface OrganizerDashboard {
  selectedCampaignId: string | null;
  campaigns: OrganizerDashboardCampaignOption[];
  kpis: OrganizerDashboardKpis;
  dailySeries: OrganizerDashboardDailyPoint[];
  paymentMethods: OrganizerDashboardPaymentMethodItem[];
  topSupporters: OrganizerDashboardSupporterItem[];
  paidOrders: OrganizerDashboardPaidOrderItem[];
}

export interface DeleteOrderResult {
  deletedOrderId: string;
  publicCode: string;
  campaignId: string;
  releasedNumbersCount: number;
}

export interface DeleteCampaignResult {
  deletedCampaignId: string;
  slug: string;
  title: string;
  deletedOrdersCount: number;
}

export interface Core {
  seedInitialData(): Promise<SeedResult>;
  listActiveCampaigns(): Promise<PublicCampaignSummary[]>;
  listPublicOrganizationsWithCampaigns(): Promise<PublicOrganizationWithCampaigns[]>;
  getPublicOrganizationBySlug(slug: string): Promise<PublicOrganizationWithCampaigns | null>;
  getPublicCampaignBySlug(slug: string): Promise<PublicCampaignDetail | null>;
  previewSelection(input: PreviewSelectionInput): Promise<CoreResult<SelectionSummary>>;
  quickPickNumbers(input: QuickPickInput): Promise<CoreResult<QuickPickResult>>;
  createOrder(input: CreateOrderInput): Promise<CoreResult<PublicOrderDetail>>;
  getPublicOrderByCode(publicCode: string): Promise<PublicOrderDetail | null>;
  listOrdersByWhatsapp(
    input: ListOrdersByWhatsappInput,
  ): Promise<CoreResult<PublicOrderDetail[]>>;
  isPaymentSimulatorEnabled(): boolean;
  simulatePaymentApproval(publicCode: string): Promise<CoreResult<PublicOrderDetail>>;
  handlePixWebhook(input: HandlePixWebhookInput): Promise<CoreResult<PixWebhookResult>>;
  expireOverdueReservations(): Promise<ExpireReservationsResult>;
  authenticateOrganizer(input: AuthenticateOrganizerInput): Promise<CoreResult<OrganizerAccount>>;
  getOrganizerById(organizerId: string): Promise<OrganizerAccount | null>;
  listOrganizers(actorOrganizerId: string): Promise<CoreResult<OrganizerAccount[]>>;
  createOrganizer(
    actorOrganizerId: string,
    input: CreateOrganizerInput,
  ): Promise<CoreResult<OrganizerAccount>>;
  changeOrganizerPassword(
    actorOrganizerId: string,
    input: ChangeOrganizerPasswordInput,
  ): Promise<CoreResult<{ changed: true }>>;
  listOrganizations(
    actorOrganizerId: string,
  ): Promise<CoreResult<OrganizationDetail[]>>;
  createOrganization(
    actorOrganizerId: string,
    input: OrganizationMutationInput,
  ): Promise<CoreResult<OrganizationDetail>>;
  updateOrganization(
    actorOrganizerId: string,
    organizationId: string,
    input: OrganizationMutationInput,
  ): Promise<CoreResult<OrganizationDetail>>;
  upsertOrganizationMember(
    actorOrganizerId: string,
    organizationId: string,
    input: { organizerId: string; role: OrganizationRole },
  ): Promise<CoreResult<OrganizationMemberItem>>;
  removeOrganizationMember(
    actorOrganizerId: string,
    organizationId: string,
    organizerId: string,
  ): Promise<CoreResult<{ removed: true }>>;
  listCampaignMembers(
    actorOrganizerId: string,
    campaignId: string,
  ): Promise<CoreResult<CampaignMemberItem[]>>;
  upsertCampaignMember(
    actorOrganizerId: string,
    campaignId: string,
    input: { organizerId: string; role?: CampaignRole },
  ): Promise<CoreResult<CampaignMemberItem>>;
  removeCampaignMember(
    actorOrganizerId: string,
    campaignId: string,
    organizerId: string,
  ): Promise<CoreResult<{ removed: true }>>;
  listCampaignSellers(
    actorOrganizerId: string,
    campaignId: string,
  ): Promise<CoreResult<CampaignSellerItem[]>>;
  createCampaignSeller(
    actorOrganizerId: string,
    campaignId: string,
    input: { name: string; code?: string | null },
  ): Promise<CoreResult<CampaignSellerItem>>;
  deleteCampaignSeller(
    actorOrganizerId: string,
    campaignId: string,
    sellerId: string,
  ): Promise<CoreResult<{ removed: true }>>;
  registerPublicCampaignSeller(
    campaignSlug: string,
    input: { name: string },
  ): Promise<CoreResult<CampaignSellerItem>>;
  assignOrderSeller(
    actorOrganizerId: string,
    orderId: string,
    sellerId: string | null,
  ): Promise<CoreResult<OrganizerOrderItem>>;
  listOrganizerCampaigns(
    actorOrganizerId: string,
  ): Promise<CoreResult<OrganizerCampaignSummary[]>>;
  getOrganizerCampaignById(
    actorOrganizerId: string,
    campaignId: string,
  ): Promise<CoreResult<OrganizerCampaignDetail>>;
  createCampaign(
    actorOrganizerId: string,
    input: CampaignMutationInput,
  ): Promise<CoreResult<OrganizerCampaignDetail>>;
  updateCampaign(
    actorOrganizerId: string,
    campaignId: string,
    input: CampaignMutationInput,
  ): Promise<CoreResult<OrganizerCampaignDetail>>;
  deleteCampaign(
    actorOrganizerId: string,
    campaignId: string,
  ): Promise<CoreResult<DeleteCampaignResult>>;
  getOrganizerCampaignOrdersPanel(
    actorOrganizerId: string,
    campaignId: string,
    filter?: OrganizerCampaignOrdersFilter,
  ): Promise<CoreResult<OrganizerCampaignOrdersPanel>>;
  getOrganizerDashboard(
    actorOrganizerId: string,
    filter?: OrganizerDashboardFilter,
  ): Promise<CoreResult<OrganizerDashboard>>;
  confirmOrderPaymentManually(
    actorOrganizerId: string,
    orderId: string,
    options?: { receiptBaseUrl?: string },
  ): Promise<CoreResult<OrganizerOrderItem>>;
  cancelOrderReservation(
    actorOrganizerId: string,
    orderId: string,
  ): Promise<CoreResult<OrganizerOrderItem>>;
  deleteOrder(
    actorOrganizerId: string,
    orderId: string,
  ): Promise<CoreResult<DeleteOrderResult>>;
  sendOrderWhatsappConfirmation(
    actorOrganizerId: string,
    orderId: string,
    options?: { receiptBaseUrl?: string },
  ): Promise<CoreResult<WhatsappConfirmationResult>>;
  setOrderWhatsappStatus(
    actorOrganizerId: string,
    orderId: string,
    status: WhatsappDeliveryStatus,
    options?: { receiptBaseUrl?: string },
  ): Promise<CoreResult<OrganizerOrderItem>>;
  exportPaidNumbersCsv(
    actorOrganizerId: string,
    campaignId: string,
  ): Promise<CoreResult<PaidNumbersCsvExport>>;
  registerManualCampaignWinner(
    actorOrganizerId: string,
    campaignId: string,
    input: RegisterManualWinnerInput,
  ): Promise<CoreResult<CampaignWinnerResult>>;
  drawRandomCampaignWinner(
    actorOrganizerId: string,
    campaignId: string,
    input?: DrawRandomWinnerInput,
  ): Promise<CoreResult<CampaignWinnerResult>>;
}
