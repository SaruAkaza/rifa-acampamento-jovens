import type { CoreError, PaymentMethod } from "./types";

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
  if (raw === "PIX" || raw === "CASH") {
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
        message: "Forma de pagamento inválida. Escolha Pix ou Dinheiro.",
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
