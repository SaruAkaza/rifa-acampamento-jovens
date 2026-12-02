import { formatWhatsappDisplay } from "./format";
import type { PaymentMethod } from "./types";

export interface PaidNumberCsvRow {
  numberLabel: string;
  participantName: string;
  participantWhatsapp: string;
  participantEmail: string | null;
  paymentMethod: PaymentMethod;
  paidAt: Date | null;
  orderPublicCode: string;
}

const CSV_HEADERS = [
  "Número",
  "Participante",
  "WhatsApp",
  "E-mail",
  "Método de pagamento",
  "Data de confirmação",
  "Código do Pedido",
] as const;

const FORMULA_PREFIX_PATTERN = /^[\t\r ]*[=+\-@]/;

function sanitizeCsvTextCell(raw: string): string {
  const value = raw ?? "";
  return FORMULA_PREFIX_PATTERN.test(value) ? `'${value}` : value;
}

function escapeCsvField(raw: string): string {
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function formatDateTimeSaoPaulo(date: Date | null): string {
  if (!date) {
    return "";
  }
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = new Map<string, string>();
  for (const part of parts) {
    map.set(part.type, part.value);
  }

  const day = map.get("day") ?? "00";
  const month = map.get("month") ?? "00";
  const year = map.get("year") ?? "0000";
  const hour = map.get("hour") ?? "00";
  const minute = map.get("minute") ?? "00";
  return `${day}/${month}/${year} ${hour}:${minute}`;
}

/**
 * Gera o conteúdo CSV em UTF-8 com BOM e quebras CRLF para abertura direta no Excel/Planilhas.
 */
export function buildPaidNumbersCsv(rows: PaidNumberCsvRow[]): string {
  const lines: string[] = [CSV_HEADERS.map(escapeCsvField).join(",")];

  for (const row of rows) {
    const cells = [
      row.numberLabel,
      sanitizeCsvTextCell(row.participantName),
      sanitizeCsvTextCell(formatWhatsappDisplay(row.participantWhatsapp)),
      sanitizeCsvTextCell(row.participantEmail ?? ""),
      row.paymentMethod === "CASH"
        ? "Dinheiro"
        : row.paymentMethod === "CARD"
          ? "Cartão"
          : "Pix",
      formatDateTimeSaoPaulo(row.paidAt),
      sanitizeCsvTextCell(row.orderPublicCode),
    ];
    lines.push(cells.map(escapeCsvField).join(","));
  }

  return `\uFEFF${lines.join("\r\n")}`;
}
