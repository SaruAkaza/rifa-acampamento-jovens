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
