import type { PaymentMethod } from "./types";

/** Rótulos de exibição dos métodos de pagamento aceitos. */
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  PIX: "Pix",
  CARD: "Cartão",
  CASH: "Dinheiro",
};

/**
 * Formata um Número da Campanha com zeros à esquerda conforme o total configurado.
 */
export function formatNumberLabel(number: number, totalNumbers: number): string {
  const digits = Math.max(2, String(totalNumbers).length);
  return String(number).padStart(digits, "0");
}

/**
 * Formata um valor em centavos inteiros para moeda brasileira (BRL).
 */
export function formatCurrencyBrl(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

/**
 * Converte um texto livre em identificador URL-amigável (slug).
 */
export function slugifyText(raw: string, maxLength = 80): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength);
}

/**
 * Formata um WhatsApp brasileiro normalizado (10 ou 11 dígitos) para exibição legível.
 */
export function formatWhatsappDisplay(digits: string): string {
  const clean = digits.replace(/\D/g, "");
  if (clean.length === 11) {
    return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7)}`;
  }
  if (clean.length === 10) {
    return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6)}`;
  }
  return digits;
}

/**
 * Formata uma data/hora ISO no padrão brasileiro (America/Sao_Paulo).
 */
export function formatDateTimeBr(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/**
 * Calcula a taxa opcional de cartão em centavos inteiros a partir de pontos-base
 * (ex.: 499 = 4,99%), sempre usando arredondamento inteiro no servidor.
 */
export function calculateCardFeeCents(
  subtotalCents: number,
  cardFeeBasisPoints: number,
): number {
  if (
    !Number.isInteger(subtotalCents) ||
    subtotalCents <= 0 ||
    !Number.isInteger(cardFeeBasisPoints) ||
    cardFeeBasisPoints <= 0
  ) {
    return 0;
  }
  return Math.round((subtotalCents * cardFeeBasisPoints) / 10_000);
}

/**
 * Formata pontos-base inteiros em percentual legível em pt-BR (ex.: 499 -> "4,99%", 500 -> "5%").
 */
export function formatBasisPointsPercent(basisPoints: number): string {
  if (!Number.isFinite(basisPoints) || basisPoints <= 0) {
    return "0%";
  }
  const percent = basisPoints / 100;
  if (Number.isInteger(percent)) {
    return `${percent}%`;
  }
  return `${percent.toFixed(2).replace(/0+$/, "").replace(".", ",")}%`;
}

/**
 * Calcula o menor valor possível para `quantity` números considerando os combos
 * configurados na campanha (programação dinâmica), nunca ultrapassando o valor regular.
 */
export function calculateComboPricing(
  quantity: number,
  unitPriceCents: number,
  combos: ReadonlyArray<{ quantity: number; totalPriceCents: number }>,
): { regularTotalCents: number; discountCents: number; totalCents: number } {
  if (!Number.isInteger(quantity) || quantity <= 0 || unitPriceCents <= 0) {
    return { regularTotalCents: 0, discountCents: 0, totalCents: 0 };
  }

  const regularTotalCents = quantity * unitPriceCents;
  const validCombos = combos.filter(
    (c) =>
      Number.isInteger(c.quantity) &&
      c.quantity >= 2 &&
      c.quantity <= quantity &&
      Number.isInteger(c.totalPriceCents) &&
      c.totalPriceCents > 0 &&
      c.totalPriceCents < c.quantity * unitPriceCents,
  );

  if (validCombos.length === 0) {
    return { regularTotalCents, discountCents: 0, totalCents: regularTotalCents };
  }

  const dp = new Array<number>(quantity + 1);
  dp[0] = 0;
  for (let i = 1; i <= quantity; i += 1) {
    let best = dp[i - 1] + unitPriceCents;
    for (const combo of validCombos) {
      if (i >= combo.quantity) {
        const candidate = dp[i - combo.quantity] + combo.totalPriceCents;
        if (candidate < best) {
          best = candidate;
        }
      }
    }
    dp[i] = best;
  }

  const totalCents = Math.min(regularTotalCents, dp[quantity]);
  return {
    regularTotalCents,
    discountCents: regularTotalCents - totalCents,
    totalCents,
  };
}
