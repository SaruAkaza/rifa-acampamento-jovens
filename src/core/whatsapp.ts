import { formatCurrencyBrl } from "./format";

export interface WhatsappConfirmationPayload {
  message: string;
  url: string;
}

/**
 * Monta a mensagem amigável de confirmação de Pedido Pago e o link oficial wa.me
 * com o Comprovante para envio assistido em 1 clique pelo Organizador.
 */
export function buildWhatsappConfirmation(input: {
  participantName: string;
  participantWhatsapp: string;
  campaignTitle: string;
  publicCode: string;
  numberLabels: string[];
  totalCents: number;
  receiptBaseUrl?: string;
}): WhatsappConfirmationPayload {
  const trimmedBase = input.receiptBaseUrl?.trim().replace(/\/+$/, "") ?? "";
  const receiptPath = `/pedidos/${encodeURIComponent(input.publicCode)}`;
  const receiptUrl = trimmedBase ? `${trimmedBase}${receiptPath}` : receiptPath;
  const totalLabel = formatCurrencyBrl(input.totalCents).replace(/\u00a0/g, " ");
  const numbersText = input.numberLabels.join(", ");

  const message = [
    `Olá, ${input.participantName}!`,
    `Seu pagamento na Campanha "${input.campaignTitle}" foi confirmado!`,
    `Pedido: ${input.publicCode}`,
    `Números garantidos: ${numbersText}`,
    `Valor pago: ${totalLabel}`,
    `Veja seu Comprovante: ${receiptUrl}`,
  ].join("\n");

  const url = `https://wa.me/55${input.participantWhatsapp}?text=${encodeURIComponent(message)}`;

  return { message, url };
}
