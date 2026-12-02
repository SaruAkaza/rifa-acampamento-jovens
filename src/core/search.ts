import type { SelectedNumberItem } from "./types";

export function normalizeSearchText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function matchesOrderSearchQuery(
  order: {
    participantName: string;
    participantWhatsapp: string;
    publicCode: string;
    numbers: SelectedNumberItem[];
    campaignTitle?: string;
  },
  search: string | undefined,
): boolean {
  const rawSearch = search?.trim() ?? "";
  if (!rawSearch) {
    return true;
  }

  const normalizedQuery = normalizeSearchText(rawSearch);
  if (normalizeSearchText(order.participantName).includes(normalizedQuery)) {
    return true;
  }

  if (
    order.campaignTitle &&
    normalizeSearchText(order.campaignTitle).includes(normalizedQuery)
  ) {
    return true;
  }

  const isDigitsOnly = /^\d+$/.test(rawSearch);
  if (!isDigitsOnly && order.publicCode.toLowerCase().includes(normalizedQuery)) {
    return true;
  }

  if (isDigitsOnly) {
    const targetNumber = Number.parseInt(rawSearch, 10);
    if (order.numbers.some((item) => item.number === targetNumber)) {
      return true;
    }
  }

  const queryDigits = rawSearch.replace(/\D/g, "");
  if (queryDigits.length >= 4) {
    const normalizedPhoneDigits =
      (queryDigits.length === 12 || queryDigits.length === 13) &&
      queryDigits.startsWith("55")
        ? queryDigits.slice(2)
        : queryDigits;
    if (
      order.participantWhatsapp.includes(queryDigits) ||
      order.participantWhatsapp.includes(normalizedPhoneDigits)
    ) {
      return true;
    }
  }

  return false;
}
