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
