import { formatCurrencyBrl } from "./format";
import type { EmailMessage, OrderReceipt } from "./types";

const RECEIPT_TIME_ZONE = "America/Sao_Paulo";

function formatDateTimeBrasilia(date: Date): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: RECEIPT_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/**
 * Monta o Comprovante de um Pedido Pago, incluindo o texto pronto para
 * copiar/compartilhar no WhatsApp do próprio Participante.
 */
export function buildOrderReceipt(input: {
  publicCode: string;
  participantName: string;
  campaignTitle: string;
  numberLabels: string[];
  totalCents: number;
  paidAt: Date;
}): OrderReceipt {
  const totalLabel = formatCurrencyBrl(input.totalCents).replace(/\u00a0/g, " ");
  const shareText = [
    "✅ Comprovante de participação",
    `Campanha: ${input.campaignTitle}`,
    `Pedido: ${input.publicCode}`,
    `Participante: ${input.participantName}`,
    `Números garantidos: ${input.numberLabels.join(", ")}`,
    `Valor pago: ${totalLabel}`,
    `Confirmado em: ${formatDateTimeBrasilia(input.paidAt)}`,
  ].join("\n");

  return {
    publicCode: input.publicCode,
    participantName: input.participantName,
    campaignTitle: input.campaignTitle,
    numbers: input.numberLabels,
    totalCents: input.totalCents,
    paidAt: input.paidAt.toISOString(),
    shareText,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Monta o e-mail de confirmação com o Comprovante de um Pedido Pago.
 */
export function buildReceiptEmail(receipt: OrderReceipt, to: string): EmailMessage {
  const htmlLines = receipt.shareText
    .split("\n")
    .map((line) => `<p style="margin:0 0 8px">${escapeHtml(line)}</p>`)
    .join("");

  return {
    to,
    subject: `Comprovante do Pedido ${receipt.publicCode} — ${receipt.campaignTitle}`,
    text: `Olá, ${receipt.participantName}! Seu pagamento foi confirmado.\n\n${receipt.shareText}\n\nGuarde este e-mail como registro da sua participação.`,
    html: `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#122620;padding:24px"><h1 style="font-size:20px;color:#166534">Pagamento confirmado!</h1><p>Olá, ${escapeHtml(receipt.participantName)}! Seus Números estão garantidos.</p><div style="border:1px solid #E2E8E2;border-radius:12px;padding:16px;background:#F8F9F6">${htmlLines}</div><p style="font-size:12px;color:#4B5D56;margin-top:16px">Guarde este e-mail como registro da sua participação.</p></body></html>`,
  };
}
