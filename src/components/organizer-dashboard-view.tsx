"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  PAYMENT_METHOD_LABELS,
  formatCurrencyBrl,
  formatDateTimeBr,
  formatWhatsappDisplay,
  type CampaignStatus,
  type OrganizerDashboard,
  type PaymentMethod,
} from "@/core/client";

const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  DRAFT: "Rascunho",
  ACTIVE: "Ativa",
  CLOSED: "Encerrada",
};

const PAYMENT_METHOD_BAR_COLOR: Record<PaymentMethod, string> = {
  PIX: "bg-[#166534]",
  CARD: "bg-[#0369A1]",
  CASH: "bg-[#B45309]",
};

const PAYMENT_METHOD_BADGE_CLASS: Record<PaymentMethod, string> = {
  PIX: "border-[#BBF7D0] bg-[#E8F5EC] text-[#166534]",
  CARD: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]",
  CASH: "border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]",
};

function formatPercentPtBr(value: number): string {
  return `${value.toFixed(1).replace(".", ",").replace(/,0$/, "")}%`;
}

function buildDashboardQueryString(
  campaignId: string | null,
  search: string,
  dateFrom: string,
  dateTo: string,
): string {
  const params = new URLSearchParams();
  if (campaignId) {
    params.set("campaignId", campaignId);
  }
  if (search.trim()) {
    params.set("search", search.trim());
  }
  if (dateFrom) {
    params.set("dateFrom", dateFrom);
  }
  if (dateTo) {
    params.set("dateTo", dateTo);
  }
  return params.toString();
}

type ChartMetric = "revenue" | "numbers";

function DailyRevenueChart({
  series,
  metric,
}: {
  series: OrganizerDashboard["dailySeries"];
  metric: ChartMetric;
}) {
  if (series.length === 0) {
    return (
      <div className="flex min-h-56 items-center justify-center rounded-xl border border-dashed border-[#E2E8E2] bg-[#F8F9F6] px-4 py-10 text-center">
        <p className="text-sm text-[#4B5D56]">
          Ainda não há Pedidos pagos para exibir na evolução diária.
        </p>
      </div>
    );
  }

  const values = series.map((point) =>
    metric === "revenue" ? point.netRevenueCents : point.numbersCount,
  );
  const maxValue = Math.max(...values, 1);

  const barWidth = 44;
  const barGap = 18;
  const paddingX = 24;
  const topPadding = 32;
  const chartHeight = 160;
  const bottomPadding = 40;
  const svgHeight = topPadding + chartHeight + bottomPadding;
  const contentWidth =
    paddingX * 2 + series.length * barWidth + Math.max(0, series.length - 1) * barGap;
  const svgWidth = Math.max(560, contentWidth);

  return (
    <div className="overflow-x-auto pb-2">
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="h-64 w-full min-w-[520px]"
        role="img"
        aria-label={
          metric === "revenue"
            ? "Gráfico de arrecadação diária no horário de Brasília"
            : "Gráfico de Números pagos por dia no horário de Brasília"
        }
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = topPadding + chartHeight * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={paddingX}
              x2={svgWidth - paddingX}
              y1={y}
              y2={y}
              stroke="#E2E8E2"
              strokeDasharray={ratio === 0 ? undefined : "4 4"}
              strokeWidth={1}
            />
          );
        })}

        {series.map((point, index) => {
          const value =
            metric === "revenue" ? point.netRevenueCents : point.numbersCount;
          const barHeight = Math.max(4, Math.round((value / maxValue) * chartHeight));
          const x = paddingX + index * (barWidth + barGap);
          const y = topPadding + chartHeight - barHeight;
          const valueLabel =
            metric === "revenue"
              ? formatCurrencyBrl(point.netRevenueCents)
              : `${point.numbersCount}`;

          return (
            <g key={point.date}>
              <title>
                {`${point.label} — ${formatCurrencyBrl(point.netRevenueCents)} líquidos (${point.numbersCount} Números, ${point.ordersCount} Pedido${point.ordersCount === 1 ? "" : "s"})`}
              </title>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                rx={6}
                fill={metric === "revenue" ? "#166534" : "#0369A1"}
              />
              <text
                x={x + barWidth / 2}
                y={y - 8}
                textAnchor="middle"
                fontSize={10}
                fontWeight={600}
                fill="#122620"
              >
                {valueLabel}
              </text>
              <text
                x={x + barWidth / 2}
                y={topPadding + chartHeight + 18}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="#4B5D56"
              >
                {point.label}
              </text>
              <text
                x={x + barWidth / 2}
                y={topPadding + chartHeight + 32}
                textAnchor="middle"
                fontSize={9}
                fill="#64748B"
              >
                {`${point.ordersCount} ped.`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function OrganizerDashboardView({
  initialDashboard,
}: {
  initialDashboard: OrganizerDashboard;
}) {
  const [dashboard, setDashboard] = useState<OrganizerDashboard>(initialDashboard);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    initialDashboard.selectedCampaignId ?? "",
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [chartMetric, setChartMetric] = useState<ChartMetric>("revenue");
  const [showAllSupporters, setShowAllSupporters] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isFirstMount = useRef(true);
  const requestIdRef = useRef(0);

  const fetchDashboard = useCallback(
    async (
      campaignIdValue: string,
      searchValue: string,
      fromValue: string,
      toValue: string,
    ) => {
      const currentRequestId = ++requestIdRef.current;
      setLoading(true);
      setErrorMessage(null);
      try {
        const qs = buildDashboardQueryString(
          campaignIdValue || null,
          searchValue,
          fromValue,
          toValue,
        );
        const url = `/api/organizador/dashboard${qs ? `?${qs}` : ""}`;
        const response = await fetch(url, { cache: "no-store" });
        const payload = (await response.json()) as {
          dashboard?: OrganizerDashboard;
          error?: { message?: string };
        };

        if (currentRequestId !== requestIdRef.current) {
          return;
        }

        if (!response.ok || !payload.dashboard) {
          setErrorMessage(
            payload.error?.message || "Não foi possível atualizar o Dashboard.",
          );
          return;
        }

        setDashboard(payload.dashboard);
      } catch {
        if (currentRequestId === requestIdRef.current) {
          setErrorMessage("Erro de conexão ao carregar os dados do Dashboard.");
        }
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void fetchDashboard(selectedCampaignId, search, dateFrom, dateTo);
    }, 220);
    return () => clearTimeout(timer);
  }, [selectedCampaignId, search, dateFrom, dateTo, fetchDashboard]);

  const { kpis } = dashboard;
  const selectedCampaign = dashboard.campaigns.find(
    (c) => c.id === (selectedCampaignId || null),
  );
  const finalizedOrdersCount =
    kpis.paidOrdersCount + kpis.expiredOrdersCount + kpis.cancelledOrdersCount;
  const goalBarWidth =
    kpis.goalProgressPercent !== null
      ? Math.min(100, Math.max(0, kpis.goalProgressPercent))
      : 0;
  const visibleSupporters = showAllSupporters
    ? dashboard.topSupporters
    : dashboard.topSupporters.slice(0, 12);

  return (
    <div className="space-y-8">
      {/* Cabeçalho e seletor de Campanha e Período */}
      <header className="flex flex-col gap-4 rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#166534]">
            Visão da Liderança e Tesouraria
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
            Dashboard Gerencial
          </h1>
          <p className="mt-1 text-sm text-[#4B5D56]">
            Acompanhe arrecadação confirmada, progresso da meta, meios de pagamento,
            apoiadores e Participantes pagos.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:min-w-[360px]">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="dashboard-campaign-filter"
              className="text-xs font-semibold text-[#122620]"
            >
              Escopo do Dashboard
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                id="dashboard-campaign-filter"
                value={selectedCampaignId}
                onChange={(event) => {
                  setSelectedCampaignId(event.target.value);
                }}
                className="flex-1 rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-3 py-2 text-sm font-medium text-[#122620] focus:border-[#166534] focus:outline-none"
              >
                <option value="">Todas as Campanhas ({dashboard.campaigns.length})</option>
                {dashboard.campaigns.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.title} ({CAMPAIGN_STATUS_LABEL[campaign.status]})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() =>
                  void fetchDashboard(selectedCampaignId, search, dateFrom, dateTo)
                }
                disabled={loading}
                className="inline-flex items-center justify-center rounded-xl border border-[#E2E8E2] bg-white px-4 py-2 text-sm font-semibold text-[#122620] transition-colors hover:bg-[#F8F9F6] disabled:opacity-60"
              >
                {loading ? "Atualizando..." : "Atualizar"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1">
              <label
                htmlFor="dashboard-date-from"
                className="block text-[11px] font-semibold text-[#4B5D56]"
              >
                De (Brasília)
              </label>
              <input
                id="dashboard-date-from"
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-2.5 py-1.5 text-xs text-[#122620] focus:border-[#166534] focus:outline-none"
              />
            </div>
            <div className="flex-1">
              <label
                htmlFor="dashboard-date-to"
                className="block text-[11px] font-semibold text-[#4B5D56]"
              >
                Até (Brasília)
              </label>
              <input
                id="dashboard-date-to"
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-2.5 py-1.5 text-xs text-[#122620] focus:border-[#166534] focus:outline-none"
              />
            </div>
            {dateFrom || dateTo ? (
              <button
                type="button"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                }}
                className="rounded-xl border border-[#E2E8E2] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B5D56] hover:bg-[#F8F9F6] hover:text-[#122620]"
              >
                Limpar período
              </button>
            ) : null}
          </div>

          {selectedCampaign ? (
            <div className="flex items-center gap-3 text-xs text-[#4B5D56]">
              <Link
                href={`/organizador/campanhas/${selectedCampaign.id}/pedidos`}
                className="font-semibold text-[#166534] hover:underline"
              >
                Gerenciar Pedidos desta Campanha →
              </Link>
            </div>
          ) : null}
        </div>
      </header>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
        >
          {errorMessage}
        </div>
      ) : null}

      {/* Cartões de KPI */}
      <section
        aria-label="Indicadores Financeiros e Operacionais"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <article className="rounded-2xl border border-[#E2E8E2] bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5D56]">
            Arrecadação Confirmada
          </p>
          <p className="mt-2 tabular-nums text-2xl font-bold text-[#166534]">
            {formatCurrencyBrl(kpis.confirmedNetCents)}
          </p>
          <p className="mt-1 text-xs text-[#4B5D56]">
            {kpis.paidOrdersCount} Pedido{kpis.paidOrdersCount === 1 ? "" : "s"} pago
            {kpis.paidOrdersCount === 1 ? "" : "s"} • {kpis.uniqueSupportersCount}{" "}
            Participante{kpis.uniqueSupportersCount === 1 ? "" : "s"}
          </p>
          {kpis.confirmedCardFeeCents > 0 ? (
            <p className="mt-2 rounded-lg bg-[#F0F9FF] px-2.5 py-1 text-xs text-[#0369A1]">
              Bruto cobrado: {formatCurrencyBrl(kpis.confirmedGrossCents)} (inclui{" "}
              {formatCurrencyBrl(kpis.confirmedCardFeeCents)} de taxa de cartão repassada)
            </p>
          ) : null}
        </article>

        <article className="rounded-2xl border border-[#E2E8E2] bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5D56]">
            Meta Financeira
          </p>
          {kpis.goalCents !== null && kpis.goalProgressPercent !== null ? (
            <>
              <p className="mt-2 tabular-nums text-2xl font-bold text-[#122620]">
                {formatPercentPtBr(kpis.goalProgressPercent)}
              </p>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E8F5EC]">
                <div
                  className="h-full rounded-full bg-[#166534] transition-all"
                  style={{ width: `${goalBarWidth}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[#4B5D56]">
                {formatCurrencyBrl(kpis.goalAchievedCents)} de{" "}
                {formatCurrencyBrl(kpis.goalCents)}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-lg font-semibold text-[#4B5D56]">Sem meta</p>
              <p className="mt-1 text-xs text-[#4B5D56]">
                Defina uma meta financeira ao editar a Campanha para acompanhar o
                progresso percentual.
              </p>
            </>
          )}
        </article>

        <article className="rounded-2xl border border-[#E2E8E2] bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5D56]">
            Números & Reservas Ativas
          </p>
          <p className="mt-2 tabular-nums text-2xl font-bold text-[#122620]">
            {kpis.paidNumbersCount}
            <span className="text-sm font-medium text-[#4B5D56]">
              {" "}
              / {kpis.totalNumbersCapacity}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#4B5D56]">
            Números confirmados como Pagos
          </p>
          <p className="mt-2 rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-xs font-medium text-[#92400E]">
            Em Reservas ativas: {formatCurrencyBrl(kpis.pendingReservedCents)} (
            {kpis.pendingReservedOrdersCount} Pedido
            {kpis.pendingReservedOrdersCount === 1 ? "" : "s"}, {kpis.reservedNumbersCount}{" "}
            Números)
          </p>
        </article>

        <article className="rounded-2xl border border-[#E2E8E2] bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5D56]">
            Ticket Médio & Conversão
          </p>
          <p className="mt-2 tabular-nums text-2xl font-bold text-[#122620]">
            {formatCurrencyBrl(kpis.averageTicketCents)}
          </p>
          <p className="mt-1 text-xs text-[#4B5D56]">
            Valor médio líquido por Pedido pago
          </p>
          <div className="mt-2 rounded-lg bg-[#F8F9F6] px-2.5 py-1.5 text-xs text-[#122620]">
            <span className="font-semibold">
              Conversão:{" "}
              {kpis.conversionRatePercent !== null
                ? formatPercentPtBr(kpis.conversionRatePercent)
                : "—"}
            </span>
            <span className="block text-[#4B5D56]">
              {finalizedOrdersCount > 0
                ? `${kpis.paidOrdersCount} pagos vs. ${kpis.expiredOrdersCount} expirados e ${kpis.cancelledOrdersCount} cancelados`
                : "Sem Pedidos finalizados ainda"}
            </span>
          </div>
        </article>
      </section>

      {/* Gráfico diário + Meios de pagamento */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section
          aria-label="Evolução Diária de Vendas"
          className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs lg:col-span-2"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#122620]">Evolução Diária</h2>
              <p className="text-xs text-[#4B5D56]">
                Pedidos confirmados agrupados por dia no horário de Brasília (BRT).
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setChartMetric("revenue")}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  chartMetric === "revenue"
                    ? "bg-[#166534] text-white"
                    : "text-[#4B5D56] hover:text-[#122620]"
                }`}
              >
                Arrecadação (R$)
              </button>
              <button
                type="button"
                onClick={() => setChartMetric("numbers")}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  chartMetric === "numbers"
                    ? "bg-[#0369A1] text-white"
                    : "text-[#4B5D56] hover:text-[#122620]"
                }`}
              >
                Números pagos
              </button>
            </div>
          </div>

          <DailyRevenueChart series={dashboard.dailySeries} metric={chartMetric} />
        </section>

        <section
          aria-label="Quebra por Forma de Pagamento"
          className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#122620]">Formas de Pagamento</h2>
          <p className="mt-0.5 text-xs text-[#4B5D56]">
            Distribuição líquida dos Pedidos confirmados entre Pix, Cartão e Dinheiro.
          </p>

          <div className="mt-5 space-y-4">
            {dashboard.paymentMethods.map((item) => (
              <div
                key={item.method}
                className="rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PAYMENT_METHOD_BADGE_CLASS[item.method]}`}
                  >
                    {PAYMENT_METHOD_LABELS[item.method]}
                  </span>
                  <span className="tabular-nums text-sm font-bold text-[#122620]">
                    {formatCurrencyBrl(item.netCents)}
                  </span>
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8E2]">
                  <div
                    className={`h-full rounded-full ${PAYMENT_METHOD_BAR_COLOR[item.method]}`}
                    style={{ width: `${Math.min(100, Math.max(0, item.sharePercent))}%` }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-xs text-[#4B5D56]">
                  <span>
                    {item.ordersCount} Pedido{item.ordersCount === 1 ? "" : "s"} •{" "}
                    {item.numbersCount} Número{item.numbersCount === 1 ? "" : "s"}
                  </span>
                  <span className="font-semibold text-[#122620]">
                    {formatPercentPtBr(item.sharePercent)}
                  </span>
                </div>
                {item.cardFeeCents > 0 ? (
                  <p className="mt-1 text-[11px] text-[#0369A1]">
                    Bruto cobrado: {formatCurrencyBrl(item.totalCents)} (inclui{" "}
                    {formatCurrencyBrl(item.cardFeeCents)} de taxa)
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Ranking de maiores apoiadores */}
      <section
        aria-label="Ranking de Maiores Apoiadores"
        className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#122620]">
              Ranking de Maiores Apoiadores
            </h2>
            <p className="text-xs text-[#4B5D56]">
              Participantes ordenados pelo total confirmado e quantidade de Números
              adquiridos.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#E8F5EC] px-3 py-1 text-xs font-semibold text-[#166534]">
              {dashboard.topSupporters.length} Participante
              {dashboard.topSupporters.length === 1 ? "" : "s"}
            </span>
            {dashboard.topSupporters.length > 12 ? (
              <button
                type="button"
                onClick={() => setShowAllSupporters((prev) => !prev)}
                className="rounded-full border border-[#E2E8E2] bg-white px-3 py-1 text-xs font-semibold text-[#122620] hover:bg-[#F8F9F6]"
              >
                {showAllSupporters
                  ? "Mostrar top 12"
                  : `Ver todos (${dashboard.topSupporters.length})`}
              </button>
            ) : null}
          </div>
        </div>

        {dashboard.topSupporters.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#E2E8E2] bg-[#F8F9F6] px-4 py-6 text-center text-sm text-[#4B5D56]">
            Nenhum Participante com Pedido pago neste escopo ainda.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleSupporters.map((supporter, index) => (
              <article
                key={supporter.participantWhatsapp}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#166534] text-xs font-bold text-white">
                      {index + 1}
                    </span>
                    <p className="truncate text-sm font-bold text-[#122620]">
                      {supporter.participantName}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-[#4B5D56]">
                    {formatWhatsappDisplay(supporter.participantWhatsapp)}
                  </p>
                  <p className="mt-1 text-xs text-[#4B5D56]">
                    {supporter.numbersCount} Número
                    {supporter.numbersCount === 1 ? "" : "s"} • {supporter.ordersCount}{" "}
                    Pedido{supporter.ordersCount === 1 ? "" : "s"}
                    {!selectedCampaignId
                      ? ` • ${supporter.campaignsCount} Campanha${supporter.campaignsCount === 1 ? "" : "s"}`
                      : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular-nums text-sm font-bold text-[#166534]">
                    {formatCurrencyBrl(supporter.netPaidCents)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#4B5D56]">
                    Último: {formatDateTimeBr(supporter.lastPaidAt)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Tabela pesquisável de Participantes pagos */}
      <section
        aria-label="Participantes Pagos"
        className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#122620]">
              Participantes Confirmados (Pagos)
            </h2>
            <p className="text-xs text-[#4B5D56]">
              Pesquise por nome, WhatsApp, Campanha, código do Pedido ou Número específico.
            </p>
          </div>

          <div className="w-full sm:max-w-xs">
            <label htmlFor="dashboard-participant-search" className="sr-only">
              Pesquisar Participantes pagos
            </label>
            <input
              id="dashboard-participant-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar nome, WhatsApp, número..."
              className="w-full rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-3.5 py-2 text-sm text-[#122620] placeholder:text-[#64748B] focus:border-[#166534] focus:outline-none"
            />
          </div>
        </div>

        {dashboard.paidOrders.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#E2E8E2] bg-[#F8F9F6] px-4 py-8 text-center text-sm text-[#4B5D56]">
            {search.trim()
              ? "Nenhum Pedido pago encontrado para a pesquisa informada."
              : "Ainda não existem Pedidos pagos neste escopo."}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8E2] text-xs font-semibold uppercase tracking-wide text-[#4B5D56]">
                  <th className="py-3 pr-4">Participante</th>
                  <th className="py-3 pr-4">Campanha</th>
                  <th className="py-3 pr-4">Números</th>
                  <th className="py-3 pr-4">Pagamento</th>
                  <th className="py-3 pr-4 text-right">Valor Pago</th>
                  <th className="py-3 text-right">Confirmação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E2]">
                {dashboard.paidOrders.map((order) => (
                  <tr key={order.id} className="align-top hover:bg-[#F8F9F6]/70">
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-[#122620]">
                        {order.participantName}
                      </p>
                      <p className="text-xs text-[#4B5D56]">
                        {formatWhatsappDisplay(order.participantWhatsapp)} •{" "}
                        <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-[11px] text-[#122620]">
                          {order.publicCode}
                        </code>
                      </p>
                    </td>
                    <td className="py-3.5 pr-4">
                      <Link
                        href={`/organizador/campanhas/${order.campaignId}/pedidos`}
                        className="font-medium text-[#166534] hover:underline"
                      >
                        {order.campaignTitle}
                      </Link>
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="flex max-w-[220px] flex-wrap gap-1">
                        {order.numbers.map((item) => (
                          <span
                            key={item.number}
                            className="inline-flex rounded-md border border-[#BBF7D0] bg-[#E8F5EC] px-1.5 py-0.5 tabular-nums text-xs font-semibold text-[#166534]"
                          >
                            {item.label}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PAYMENT_METHOD_BADGE_CLASS[order.paymentMethod]}`}
                      >
                        {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 text-right">
                      <span className="tabular-nums font-bold text-[#122620]">
                        {formatCurrencyBrl(order.totalCents)}
                      </span>
                      {order.cardFeeCents > 0 ? (
                        <span className="block text-[11px] text-[#0369A1]">
                          (inclui {formatCurrencyBrl(order.cardFeeCents)} taxa)
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3.5 text-right text-xs text-[#4B5D56]">
                      {formatDateTimeBr(order.paidAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
