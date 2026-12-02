import { formatNumberLabel } from "./format";
import type {
  CampaignStatus,
  OrganizerDashboard,
  OrganizerDashboardCampaignOption,
  OrganizerDashboardDailyPoint,
  OrganizerDashboardKpis,
  OrganizerDashboardPaidOrderItem,
  OrganizerDashboardPaymentMethodItem,
  OrganizerDashboardSupporterItem,
  PaymentMethod,
} from "./types";

const PAYMENT_METHOD_ORDER: PaymentMethod[] = ["PIX", "CARD", "CASH"];

const SAO_PAULO_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export interface DashboardCampaignRow {
  id: string;
  slug: string;
  title: string;
  status: CampaignStatus;
  goalCents: number | null;
  totalNumbers: number;
}

export interface DashboardOrderRow {
  id: string;
  publicCode: string;
  campaignId: string;
  campaignSlug: string;
  campaignTitle: string;
  campaignTotalNumbers: number;
  participantName: string;
  participantWhatsapp: string;
  paymentMethod: PaymentMethod;
  status: "RESERVED" | "PAID" | "EXPIRED" | "CANCELLED";
  cardFeeCents: number;
  totalCents: number;
  numbers: number[];
  createdAt: Date;
  paidAt: Date | null;
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatSaoPauloDateKey(date: Date): { dateKey: string; label: string } {
  const dateKey = SAO_PAULO_DATE_FORMATTER.format(date);
  const [, month, day] = dateKey.split("-");
  return { dateKey, label: `${day}/${month}` };
}

function normalizeTextForSearch(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function matchesPaidOrderSearch(
  order: OrganizerDashboardPaidOrderItem,
  search: string | undefined,
): boolean {
  const rawSearch = search?.trim() ?? "";
  if (!rawSearch) {
    return true;
  }

  const normalizedQuery = normalizeTextForSearch(rawSearch);
  if (
    normalizeTextForSearch(order.participantName).includes(normalizedQuery) ||
    normalizeTextForSearch(order.campaignTitle).includes(normalizedQuery)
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

export function buildOrganizerDashboardData(params: {
  allCampaigns: DashboardCampaignRow[];
  selectedCampaignId: string | null;
  orders: DashboardOrderRow[];
  search?: string;
}): OrganizerDashboard {
  const campaignOptions: OrganizerDashboardCampaignOption[] = params.allCampaigns.map(
    (campaign) => ({
      id: campaign.id,
      slug: campaign.slug,
      title: campaign.title,
      status: campaign.status,
      goalCents: campaign.goalCents,
      totalNumbers: campaign.totalNumbers,
    }),
  );

  const scopedCampaigns = params.selectedCampaignId
    ? params.allCampaigns.filter((c) => c.id === params.selectedCampaignId)
    : params.allCampaigns;

  const totalNumbersCapacity = scopedCampaigns.reduce(
    (sum, campaign) => sum + campaign.totalNumbers,
    0,
  );

  const campaignsWithGoal = scopedCampaigns.filter(
    (campaign) => campaign.goalCents !== null,
  );
  const goalCents =
    campaignsWithGoal.length > 0
      ? campaignsWithGoal.reduce((sum, campaign) => sum + (campaign.goalCents ?? 0), 0)
      : null;

  let confirmedGrossCents = 0;
  let confirmedNetCents = 0;
  let confirmedCardFeeCents = 0;
  let pendingReservedCents = 0;
  let pendingReservedOrdersCount = 0;
  let paidOrdersCount = 0;
  let expiredOrdersCount = 0;
  let cancelledOrdersCount = 0;
  let paidNumbersCount = 0;
  let reservedNumbersCount = 0;

  const dailyMap = new Map<string, OrganizerDashboardDailyPoint>();
  const paymentMethodMap = new Map<
    PaymentMethod,
    {
      ordersCount: number;
      numbersCount: number;
      totalCents: number;
      netCents: number;
      cardFeeCents: number;
    }
  >();
  for (const method of PAYMENT_METHOD_ORDER) {
    paymentMethodMap.set(method, {
      ordersCount: 0,
      numbersCount: 0,
      totalCents: 0,
      netCents: 0,
      cardFeeCents: 0,
    });
  }

  const supportersMap = new Map<
    string,
    {
      participantWhatsapp: string;
      participantName: string;
      ordersCount: number;
      numbersCount: number;
      totalPaidCents: number;
      netPaidCents: number;
      campaignIds: Set<string>;
      lastPaidAtMs: number;
      lastPaidAt: string;
    }
  >();

  const allPaidOrders: OrganizerDashboardPaidOrderItem[] = [];

  for (const order of params.orders) {
    if (order.status === "RESERVED") {
      pendingReservedOrdersCount += 1;
      pendingReservedCents += order.totalCents;
      reservedNumbersCount += order.numbers.length;
      continue;
    }
    if (order.status === "EXPIRED") {
      expiredOrdersCount += 1;
      continue;
    }
    if (order.status === "CANCELLED") {
      cancelledOrdersCount += 1;
      continue;
    }

    const cardFeeCents = order.cardFeeCents;
    const subtotalCents = order.totalCents - cardFeeCents;
    const quantity = order.numbers.length;
    const effectivePaidAt = order.paidAt ?? order.createdAt;
    const paidAtIso = effectivePaidAt.toISOString();

    paidOrdersCount += 1;
    paidNumbersCount += quantity;
    confirmedGrossCents += order.totalCents;
    confirmedCardFeeCents += cardFeeCents;
    confirmedNetCents += subtotalCents;

    const { dateKey, label } = formatSaoPauloDateKey(effectivePaidAt);
    const existingDay = dailyMap.get(dateKey);
    if (existingDay) {
      existingDay.revenueCents += order.totalCents;
      existingDay.netRevenueCents += subtotalCents;
      existingDay.cardFeeCents += cardFeeCents;
      existingDay.ordersCount += 1;
      existingDay.numbersCount += quantity;
    } else {
      dailyMap.set(dateKey, {
        date: dateKey,
        label,
        revenueCents: order.totalCents,
        netRevenueCents: subtotalCents,
        cardFeeCents,
        ordersCount: 1,
        numbersCount: quantity,
      });
    }

    const methodStats = paymentMethodMap.get(order.paymentMethod);
    if (methodStats) {
      methodStats.ordersCount += 1;
      methodStats.numbersCount += quantity;
      methodStats.totalCents += order.totalCents;
      methodStats.netCents += subtotalCents;
      methodStats.cardFeeCents += cardFeeCents;
    }

    const paidAtMs = effectivePaidAt.getTime();
    const existingSupporter = supportersMap.get(order.participantWhatsapp);
    if (existingSupporter) {
      existingSupporter.ordersCount += 1;
      existingSupporter.numbersCount += quantity;
      existingSupporter.totalPaidCents += order.totalCents;
      existingSupporter.netPaidCents += subtotalCents;
      existingSupporter.campaignIds.add(order.campaignId);
      if (paidAtMs >= existingSupporter.lastPaidAtMs) {
        existingSupporter.lastPaidAtMs = paidAtMs;
        existingSupporter.lastPaidAt = paidAtIso;
        existingSupporter.participantName = order.participantName;
      }
    } else {
      supportersMap.set(order.participantWhatsapp, {
        participantWhatsapp: order.participantWhatsapp,
        participantName: order.participantName,
        ordersCount: 1,
        numbersCount: quantity,
        totalPaidCents: order.totalCents,
        netPaidCents: subtotalCents,
        campaignIds: new Set([order.campaignId]),
        lastPaidAtMs: paidAtMs,
        lastPaidAt: paidAtIso,
      });
    }

    allPaidOrders.push({
      id: order.id,
      publicCode: order.publicCode,
      campaignId: order.campaignId,
      campaignSlug: order.campaignSlug,
      campaignTitle: order.campaignTitle,
      participantName: order.participantName,
      participantWhatsapp: order.participantWhatsapp,
      paymentMethod: order.paymentMethod,
      numbers: order.numbers.map((value) => ({
        number: value,
        label: formatNumberLabel(value, order.campaignTotalNumbers),
      })),
      quantity,
      subtotalCents,
      cardFeeCents,
      totalCents: order.totalCents,
      paidAt: paidAtIso,
    });
  }

  const resolvedDenominator =
    paidOrdersCount + expiredOrdersCount + cancelledOrdersCount;
  const conversionRatePercent =
    resolvedDenominator > 0
      ? roundToOneDecimal((paidOrdersCount / resolvedDenominator) * 100)
      : null;

  const averageTicketCents =
    paidOrdersCount > 0 ? Math.round(confirmedGrossCents / paidOrdersCount) : 0;

  const goalProgressPercent =
    goalCents !== null && goalCents > 0
      ? roundToOneDecimal((confirmedNetCents / goalCents) * 100)
      : null;

  const dailySeries = [...dailyMap.values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  const paymentMethods: OrganizerDashboardPaymentMethodItem[] = PAYMENT_METHOD_ORDER.map(
    (method) => {
      const stats = paymentMethodMap.get(method)!;
      const sharePercent =
        confirmedGrossCents > 0
          ? roundToOneDecimal((stats.totalCents / confirmedGrossCents) * 100)
          : 0;
      return {
        method,
        ordersCount: stats.ordersCount,
        numbersCount: stats.numbersCount,
        totalCents: stats.totalCents,
        netCents: stats.netCents,
        cardFeeCents: stats.cardFeeCents,
        sharePercent,
      };
    },
  );

  const topSupporters: OrganizerDashboardSupporterItem[] = [...supportersMap.values()]
    .map((supporter) => ({
      participantWhatsapp: supporter.participantWhatsapp,
      participantName: supporter.participantName,
      ordersCount: supporter.ordersCount,
      numbersCount: supporter.numbersCount,
      totalPaidCents: supporter.totalPaidCents,
      netPaidCents: supporter.netPaidCents,
      campaignsCount: supporter.campaignIds.size,
      lastPaidAt: supporter.lastPaidAt,
    }))
    .sort((a, b) => {
      if (b.totalPaidCents !== a.totalPaidCents) {
        return b.totalPaidCents - a.totalPaidCents;
      }
      if (b.numbersCount !== a.numbersCount) {
        return b.numbersCount - a.numbersCount;
      }
      return a.participantName.localeCompare(b.participantName, "pt-BR");
    });

  allPaidOrders.sort(
    (a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime(),
  );

  const filteredPaidOrders = allPaidOrders.filter((order) =>
    matchesPaidOrderSearch(order, params.search),
  );

  const kpis: OrganizerDashboardKpis = {
    confirmedGrossCents,
    confirmedNetCents,
    confirmedCardFeeCents,
    pendingReservedCents,
    pendingReservedOrdersCount,
    paidOrdersCount,
    expiredOrdersCount,
    cancelledOrdersCount,
    paidNumbersCount,
    reservedNumbersCount,
    totalNumbersCapacity,
    averageTicketCents,
    conversionRatePercent,
    goalCents,
    goalProgressPercent,
    uniqueSupportersCount: supportersMap.size,
  };

  return {
    selectedCampaignId: params.selectedCampaignId,
    campaigns: campaignOptions,
    kpis,
    dailySeries,
    paymentMethods,
    topSupporters,
    paidOrders: filteredPaidOrders,
  };
}
