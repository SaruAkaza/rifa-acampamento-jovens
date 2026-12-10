import type {
  AutomaticPixProvider,
  CampaignComboInput,
  CampaignImageInput,
  CampaignMutationInput,
  CampaignStatus,
  PixMode,
} from "@/core/client";

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asOptionalString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function asOptionalPositiveInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : Number.NaN;
}

export function parseCampaignMutationBody(raw: unknown): CampaignMutationInput | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const body = raw as Record<string, unknown>;
  const imagesRaw = Array.isArray(body.images) ? body.images : [];
  const images: CampaignImageInput[] = imagesRaw.map((item) => {
    const record = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      url: asString(record.url),
      alt: asString(record.alt),
    };
  });

  const combos: CampaignComboInput[] | undefined = Array.isArray(body.combos)
    ? body.combos.map((item) => {
        const record =
          item && typeof item === "object" ? (item as Record<string, unknown>) : {};
        return {
          quantity: asNumber(record.quantity),
          totalPriceCents: asNumber(record.totalPriceCents),
        };
      })
    : undefined;

  return {
    organizationId: asOptionalString(body.organizationId),
    title: asString(body.title),
    slug: asString(body.slug),
    subtitle: asString(body.subtitle),
    description: asString(body.description),
    prizeDescription: asString(body.prizeDescription),
    drawRule: asString(body.drawRule),
    status: asString(body.status) as CampaignStatus,
    totalNumbers: asNumber(body.totalNumbers),
    unitPriceCents: asNumber(body.unitPriceCents),
    maxNumbersPerOrder: asNumber(body.maxNumbersPerOrder),
    reservationExpirationMinutes: asNumber(body.reservationExpirationMinutes),
    pixMode: asString(body.pixMode) as PixMode,
    acceptsCash: Boolean(body.acceptsCash),
    acceptsCard: Boolean(body.acceptsCard),
    cardFeeBasisPoints:
      body.cardFeeBasisPoints === undefined ? 0 : asNumber(body.cardFeeBasisPoints),
    cardMaxInstallments:
      body.cardMaxInstallments === undefined ? 12 : asNumber(body.cardMaxInstallments),
    goalCents: asOptionalPositiveInt(body.goalCents),
    showSellerRanking: Boolean(body.showSellerRanking),
    allowSellerSelfRegistration: body.allowSellerSelfRegistration !== false,
    combos,
    coverImageUrl: asOptionalString(body.coverImageUrl),
    pixKey: asOptionalString(body.pixKey),
    pixReceiverName: asOptionalString(body.pixReceiverName),
    pixReceiverCity: asOptionalString(body.pixReceiverCity),
    automaticPixProvider: asOptionalString(
      body.automaticPixProvider,
    ) as AutomaticPixProvider | null,
    automaticPixAccessToken: asOptionalString(body.automaticPixAccessToken),
    automaticPixWebhookSecret: asOptionalString(body.automaticPixWebhookSecret),
    clearAutomaticPixWebhookSecret: Boolean(body.clearAutomaticPixWebhookSecret),
    images,
  };
}
