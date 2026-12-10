import type {
  AutomaticPixProvider,
  CampaignComboInput,
  CampaignImageInput,
  CampaignMutationInput,
  CampaignStatus,
  CoreError,
  PaymentMethod,
  PixMode,
} from "./types";

export function normalizeParticipantName(raw: string): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const normalized = raw.trim().replace(/\s+/g, " ");
  if (normalized.length < 3) {
    return null;
  }
  const parts = normalized.split(" ").filter((part) => part.length > 0);
  if (parts.length < 2) {
    return null;
  }
  return normalized;
}

export function normalizeBrazilianWhatsapp(raw: string): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  let digits = raw.replace(/\D/g, "");
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10 && digits.length !== 11) {
    return null;
  }
  if (!/^[1-9][1-9]/.test(digits)) {
    return null;
  }
  if (/^(\d)\1+$/.test(digits)) {
    return null;
  }
  return digits;
}

export function normalizeOptionalEmail(
  raw: string | null | undefined,
): { valid: true; email: string | null } | { valid: false } {
  if (raw === undefined || raw === null) {
    return { valid: true, email: null };
  }
  if (typeof raw !== "string") {
    return { valid: false };
  }
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length === 0) {
    return { valid: true, email: null };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { valid: false };
  }
  return { valid: true, email: trimmed };
}

export function parsePaymentMethod(raw: unknown): PaymentMethod | null {
  if (raw === "PIX" || raw === "CARD" || raw === "CASH") {
    return raw;
  }
  return null;
}

export interface ValidatedOrderParticipant {
  participantName: string;
  participantWhatsapp: string;
  participantEmail: string | null;
  paymentMethod: PaymentMethod;
}

export function validateOrderParticipantInput(input: {
  participantName: string;
  participantWhatsapp: string;
  participantEmail?: string | null;
  paymentMethod: PaymentMethod;
}): { ok: true; data: ValidatedOrderParticipant } | { ok: false; error: CoreError } {
  const participantName = normalizeParticipantName(input.participantName);
  if (!participantName) {
    return {
      ok: false,
      error: {
        code: "INVALID_PARTICIPANT_NAME",
        message: "Informe o nome completo (nome e sobrenome) do Participante.",
      },
    };
  }

  const participantWhatsapp = normalizeBrazilianWhatsapp(input.participantWhatsapp);
  if (!participantWhatsapp) {
    return {
      ok: false,
      error: {
        code: "INVALID_WHATSAPP",
        message: "Informe um número de WhatsApp válido com DDD.",
      },
    };
  }

  const emailResult = normalizeOptionalEmail(input.participantEmail);
  if (!emailResult.valid) {
    return {
      ok: false,
      error: {
        code: "INVALID_EMAIL",
        message: "Informe um endereço de e-mail válido ou deixe o campo em branco.",
      },
    };
  }

  const paymentMethod = parsePaymentMethod(input.paymentMethod);
  if (!paymentMethod) {
    return {
      ok: false,
      error: {
        code: "INVALID_PAYMENT_METHOD",
        message: "Forma de pagamento inválida. Escolha Pix, Cartão ou Dinheiro.",
      },
    };
  }

  return {
    ok: true,
    data: {
      participantName,
      participantWhatsapp,
      participantEmail: emailResult.email,
      paymentMethod,
    },
  };
}

export function validateCreateOrganizerInput(input: {
  name: string;
  email: string;
  password: string;
}): { ok: true; data: { name: string; email: string; password: string } } | { ok: false; error: CoreError } {
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 3) {
    return {
      ok: false,
      error: {
        code: "INVALID_ORGANIZER_NAME",
        message: "Informe o nome do Organizador (mínimo de 3 caracteres).",
      },
    };
  }

  const emailResult = normalizeOptionalEmail(input.email);
  if (!emailResult.valid || !emailResult.email) {
    return {
      ok: false,
      error: {
        code: "INVALID_EMAIL",
        message: "Informe um endereço de e-mail válido para o Organizador.",
      },
    };
  }

  const password = typeof input.password === "string" ? input.password : "";
  if (password.length < 6) {
    return {
      ok: false,
      error: {
        code: "INVALID_PASSWORD",
        message: "A senha deve ter pelo menos 6 caracteres.",
      },
    };
  }

  return {
    ok: true,
    data: {
      name,
      email: emailResult.email,
      password,
    },
  };
}

export function normalizeCampaignSlug(raw: string): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 2 || normalized.length > 80) {
    return null;
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function validateCampaignImageUrl(raw: string): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  if (
    trimmed.startsWith("/api/uploads/") ||
    trimmed.startsWith("/uploads/") ||
    trimmed.startsWith("/images/")
  ) {
    if (trimmed.includes("..") || trimmed.includes("\\") || trimmed.includes("?") || trimmed.includes("#")) {
      return null;
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (host === "drive.google.com") {
        const fileMatch = parsed.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)/);
        const fileId = fileMatch?.[1] ?? parsed.searchParams.get("id");
        if (fileId && /^[A-Za-z0-9_-]+$/.test(fileId)) {
          return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}`;
        }
      }
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export interface ValidatedCampaignData {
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
  acceptsCard: boolean;
  cardFeeBasisPoints: number;
  cardMaxInstallments: number;
  goalCents: number | null;
  showSellerRanking: boolean;
  allowSellerSelfRegistration: boolean;
  combos: CampaignComboInput[];
  coverImageUrl: string | null;
  pixKey: string | null;
  pixReceiverName: string | null;
  pixReceiverCity: string | null;
  automaticPixProvider: AutomaticPixProvider | null;
  automaticPixAccessToken: string | null;
  automaticPixWebhookSecret: string | null;
  clearAutomaticPixWebhookSecret: boolean;
  images: CampaignImageInput[];
}

export function validateCampaignInput(
  input: CampaignMutationInput,
  options?: { existingHasAccessToken?: boolean },
): { ok: true; data: ValidatedCampaignData } | { ok: false; error: CoreError } {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const subtitle = typeof input.subtitle === "string" ? input.subtitle.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const prizeDescription =
    typeof input.prizeDescription === "string" ? input.prizeDescription.trim() : "";
  const drawRule = typeof input.drawRule === "string" ? input.drawRule.trim() : "";

  if (!title || !subtitle || !description || !prizeDescription || !drawRule) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "Preencha título, subtítulo, descrição, prêmio e regra do sorteio da Campanha.",
      },
    };
  }

  const slug = normalizeCampaignSlug(input.slug);
  if (!slug) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_SLUG",
        message:
          "Informe um slug válido para a URL (apenas letras minúsculas, números e hífens, entre 2 e 80 caracteres).",
      },
    };
  }

  if (input.status !== "DRAFT" && input.status !== "ACTIVE" && input.status !== "CLOSED") {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "Status da Campanha inválido.",
      },
    };
  }

  if (
    !Number.isInteger(input.totalNumbers) ||
    input.totalNumbers < 1 ||
    input.totalNumbers > 10000
  ) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "A quantidade de Números deve ser um inteiro entre 1 e 10.000.",
      },
    };
  }

  if (!Number.isInteger(input.unitPriceCents) || input.unitPriceCents < 1) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "O valor por Número deve ser maior que zero.",
      },
    };
  }

  if (
    !Number.isInteger(input.maxNumbersPerOrder) ||
    input.maxNumbersPerOrder < 1 ||
    input.maxNumbersPerOrder > input.totalNumbers
  ) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: `O limite máximo por Pedido deve ser entre 1 e ${input.totalNumbers} Números.`,
      },
    };
  }

  if (
    !Number.isInteger(input.reservationExpirationMinutes) ||
    input.reservationExpirationMinutes < 1 ||
    input.reservationExpirationMinutes > 10080
  ) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "O prazo de expiração da Reserva deve ser entre 1 e 10.080 minutos.",
      },
    };
  }

  if (input.pixMode !== "STATIC" && input.pixMode !== "AUTOMATIC") {
    return {
      ok: false,
      error: {
        code: "INVALID_PIX_CONFIG",
        message: "Modo de Pix inválido.",
      },
    };
  }

  if (typeof input.acceptsCash !== "boolean") {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "Informe se a Campanha aceita pagamento em Dinheiro.",
      },
    };
  }

  const acceptsCard = input.acceptsCard === undefined ? false : input.acceptsCard;
  if (typeof acceptsCard !== "boolean") {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "Informe se a Campanha aceita pagamento com Cartão.",
      },
    };
  }

  const cardFeeBasisPoints =
    input.cardFeeBasisPoints === undefined ? 0 : input.cardFeeBasisPoints;
  if (
    !Number.isInteger(cardFeeBasisPoints) ||
    cardFeeBasisPoints < 0 ||
    cardFeeBasisPoints > 3000
  ) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "A taxa opcional do Cartão deve ser entre 0% e 30%.",
      },
    };
  }

  const cardMaxInstallments =
    input.cardMaxInstallments === undefined ? 12 : input.cardMaxInstallments;
  if (
    !Number.isInteger(cardMaxInstallments) ||
    cardMaxInstallments < 1 ||
    cardMaxInstallments > 12
  ) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "O limite de parcelas no Cartão deve ser um inteiro entre 1x e 12x.",
      },
    };
  }

  const goalCents = input.goalCents === undefined ? null : input.goalCents;
  if (goalCents !== null && (!Number.isInteger(goalCents) || goalCents < 1)) {
    return {
      ok: false,
      error: {
        code: "INVALID_CAMPAIGN_DATA",
        message: "A meta financeira da Campanha deve ser maior que zero ou ficar em branco.",
      },
    };
  }

  const imagesInput = Array.isArray(input.images) ? input.images : [];
  const validatedImages: CampaignImageInput[] = [];
  for (const item of imagesInput) {
    const validUrl = validateCampaignImageUrl(item?.url ?? "");
    if (!validUrl) {
      return {
        ok: false,
        error: {
          code: "INVALID_CAMPAIGN_IMAGE",
          message:
            "URL de imagem inválida. Envie uma imagem local ou informe um endereço http(s) válido.",
        },
      };
    }
    const alt = typeof item.alt === "string" && item.alt.trim() ? item.alt.trim() : title;
    validatedImages.push({ url: validUrl, alt });
  }

  let coverImageUrl: string | null = null;
  const rawCoverImageUrl = normalizeOptionalText(input.coverImageUrl);
  if (rawCoverImageUrl) {
    const validCoverUrl = validateCampaignImageUrl(rawCoverImageUrl);
    if (!validCoverUrl) {
      return {
        ok: false,
        error: {
          code: "INVALID_CAMPAIGN_IMAGE",
          message:
            "URL da foto de capa inválida. Envie uma imagem local ou informe um endereço http(s) válido.",
        },
      };
    }
    coverImageUrl = validCoverUrl;
  }

  const pixKey = normalizeOptionalText(input.pixKey);
  const pixReceiverName = normalizeOptionalText(input.pixReceiverName);
  const pixReceiverCity = normalizeOptionalText(input.pixReceiverCity);
  const automaticPixAccessToken = normalizeOptionalText(input.automaticPixAccessToken);
  const automaticPixWebhookSecret = normalizeOptionalText(input.automaticPixWebhookSecret);
  const clearAutomaticPixWebhookSecret = Boolean(input.clearAutomaticPixWebhookSecret);

  const usesMercadoPago = input.pixMode === "AUTOMATIC" || acceptsCard;
  let automaticPixProvider: AutomaticPixProvider | null = null;
  if (usesMercadoPago) {
    const rawProvider = input.automaticPixProvider ?? "MERCADO_PAGO";
    if (rawProvider !== "MERCADO_PAGO") {
      return {
        ok: false,
        error: {
          code: "INVALID_PIX_CONFIG",
          message: "Provedor de pagamento do Mercado Pago inválido.",
        },
      };
    }
    automaticPixProvider = rawProvider;
  }

  if (input.status === "ACTIVE") {
    if (input.pixMode === "STATIC" && (!pixKey || !pixReceiverName || !pixReceiverCity)) {
      return {
        ok: false,
        error: {
          code: "INVALID_PIX_CONFIG",
          message:
            "Para ativar a Campanha em Pix Estático, informe chave Pix, nome do recebedor e cidade.",
        },
      };
    }

    if (
      usesMercadoPago &&
      !automaticPixAccessToken &&
      !options?.existingHasAccessToken
    ) {
      return {
        ok: false,
        error: {
          code: "INVALID_PIX_CONFIG",
          message:
            input.pixMode === "AUTOMATIC"
              ? "Para ativar a Campanha em Pix Automático, informe o token de acesso do provedor."
              : "Para ativar pagamento com Cartão na Campanha, informe o Access Token do Mercado Pago.",
        },
      };
    }
  }

  const rawCombos = Array.isArray(input.combos) ? input.combos : [];
  const validatedCombos: CampaignComboInput[] = [];
  const seenComboQuantities = new Set<number>();
  for (const combo of rawCombos) {
    const qty = typeof combo?.quantity === "number" ? combo.quantity : Number.NaN;
    const price =
      typeof combo?.totalPriceCents === "number" ? combo.totalPriceCents : Number.NaN;
    if (
      !Number.isInteger(qty) ||
      qty < 2 ||
      qty > input.maxNumbersPerOrder ||
      !Number.isInteger(price) ||
      price <= 0 ||
      price >= qty * input.unitPriceCents
    ) {
      return {
        ok: false,
        error: {
          code: "INVALID_CAMPAIGN_COMBO",
          message:
            "Cada combo deve ter quantidade entre 2 e o máximo por pedido, com valor promocional menor que o preço normal.",
        },
      };
    }
    if (seenComboQuantities.has(qty)) {
      return {
        ok: false,
        error: {
          code: "INVALID_CAMPAIGN_COMBO",
          message: `Não repita a mesma quantidade (${qty} números) em mais de um combo.`,
        },
      };
    }
    seenComboQuantities.add(qty);
    validatedCombos.push({ quantity: qty, totalPriceCents: price });
  }
  validatedCombos.sort((a, b) => a.quantity - b.quantity);

  return {
    ok: true,
    data: {
      title,
      slug,
      subtitle,
      description,
      prizeDescription,
      drawRule,
      status: input.status,
      totalNumbers: input.totalNumbers,
      unitPriceCents: input.unitPriceCents,
      maxNumbersPerOrder: input.maxNumbersPerOrder,
      reservationExpirationMinutes: input.reservationExpirationMinutes,
      pixMode: input.pixMode,
      acceptsCash: input.acceptsCash,
      acceptsCard,
      cardFeeBasisPoints,
      cardMaxInstallments,
      goalCents,
      showSellerRanking: Boolean(input.showSellerRanking),
      allowSellerSelfRegistration: input.allowSellerSelfRegistration !== false,
      combos: validatedCombos,
      coverImageUrl,
      pixKey,
      pixReceiverName,
      pixReceiverCity,
      automaticPixProvider,
      automaticPixAccessToken: usesMercadoPago ? automaticPixAccessToken : null,
      automaticPixWebhookSecret:
        usesMercadoPago && !clearAutomaticPixWebhookSecret
          ? automaticPixWebhookSecret
          : null,
      clearAutomaticPixWebhookSecret,
      images: validatedImages,
    },
  };
}
