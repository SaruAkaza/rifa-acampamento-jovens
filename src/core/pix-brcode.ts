export interface StaticPixBrCodeInput {
  pixKey: string;
  receiverName: string;
  receiverCity: string;
  amountCents: number;
  txid: string;
}

function tlv(id: string, value: string): string {
  const length = String(value.length).padStart(2, "0");
  return `${id}${length}${value}`;
}

function normalizeAsciiField(
  raw: string,
  maxLength: number,
  fallback: string,
  uppercase: boolean,
): string {
  const stripped = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const normalized = (stripped.length > 0 ? stripped : fallback).slice(0, maxLength).trim();
  const value = normalized.length > 0 ? normalized : fallback.slice(0, maxLength);
  return uppercase ? value.toUpperCase() : value;
}

function normalizeTxid(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9]/g, "").slice(0, 25);
  return cleaned.length > 0 ? cleaned : "***";
}

function computeCrc16Ccitt(payloadWithCrcPrefix: string): string {
  let crc = 0xffff;
  const bytes = Buffer.from(payloadWithCrcPrefix, "utf8");

  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Gera o payload BR Code (EMVCo / BACEN) determinístico para Pix Estático.
 */
export function buildStaticPixBrCode(input: StaticPixBrCodeInput): string {
  const pixKey = input.pixKey.trim();
  const receiverName = normalizeAsciiField(input.receiverName, 25, "ORGANIZADOR", false);
  const receiverCity = normalizeAsciiField(input.receiverCity, 15, "SAO PAULO", true);
  const amountText = (input.amountCents / 100).toFixed(2);
  const txid = normalizeTxid(input.txid);

  const merchantAccountInfo = tlv("00", "br.gov.bcb.pix") + tlv("01", pixKey);
  const additionalDataField = tlv("05", txid);

  const payloadWithoutCrc =
    tlv("00", "01") +
    tlv("26", merchantAccountInfo) +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("54", amountText) +
    tlv("58", "BR") +
    tlv("59", receiverName) +
    tlv("60", receiverCity) +
    tlv("62", additionalDataField) +
    "6304";

  return payloadWithoutCrc + computeCrc16Ccitt(payloadWithoutCrc);
}
