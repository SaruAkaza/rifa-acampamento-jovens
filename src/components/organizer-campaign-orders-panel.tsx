"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatCurrencyBrl,
  formatWhatsappDisplay,
  type OrderStatus,
  type OrganizerCampaignOrdersPanel as PanelData,
  type OrganizerOrderItem,
  type PaymentMethod,
  type WhatsappDeliveryStatus,
} from "@/core/client";
import { OrganizerCampaignDrawCard } from "./organizer-campaign-draw-card";
import { CampaignSellersPodium } from "./campaign-sellers-podium";
import { PAYMENT_METHOD_LABEL } from "@/lib/order-presentation";

const ORDER_STATUS_META: Record<OrderStatus, { label: string; className: string }> = {
  RESERVED: {
    label: "Reservado",
    className: "border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]",
  },
  PAID: {
    label: "Pago",
    className: "border-[#BBF7D0] bg-[#E8F5EC] text-[#166534]",
  },
  EXPIRED: {
    label: "Expirado",
    className: "border-[#E2E8E2] bg-[#F1F5F9] text-[#475569]",
  },
  CANCELLED: {
    label: "Cancelado",
    className: "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]",
  },
};

const WHATSAPP_STATUS_META: Record<
  WhatsappDeliveryStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: "WhatsApp Pendente",
    className: "border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]",
  },
  SENT: {
    label: "WhatsApp enviado",
    className: "border-[#BBF7D0] bg-[#E8F5EC] text-[#166534]",
  },
};

interface FilterState {
  search: string;
  status: "" | OrderStatus;
  paymentMethod: "" | PaymentMethod;
  whatsappStatus: "" | WhatsappDeliveryStatus;
}

const INITIAL_FILTERS: FilterState = {
  search: "",
  status: "",
  paymentMethod: "",
  whatsappStatus: "",
};

function formatDateTimeBr(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function buildPanelQueryString(filters: FilterState): string {
  const params = new URLSearchParams();
  if (filters.search.trim()) {
    params.set("search", filters.search.trim());
  }
  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.paymentMethod) {
    params.set("paymentMethod", filters.paymentMethod);
  }
  if (filters.whatsappStatus) {
    params.set("whatsappStatus", filters.whatsappStatus);
  }
  return params.toString();
}

export function OrganizerCampaignOrdersPanel({
  initialPanel,
}: {
  initialPanel: PanelData;
}) {
  const [panel, setPanel] = useState<PanelData>(initialPanel);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [loadingList, setLoadingList] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [confirmingCancelId, setConfirmingCancelId] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isFirstMount = useRef(true);

  async function handleAssignSeller(order: OrganizerOrderItem, sellerId: string) {
    setBusyOrderId(order.id);
    setFeedback(null);
    try {
      const response = await fetch(`/api/organizador/pedidos/${order.id}/vendedor`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerId: sellerId || null }),
      });
      const payload = (await response.json().catch(() => null)) as {
        order?: OrganizerOrderItem;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.order) {
        setFeedback({
          type: "error",
          text: payload?.error?.message ?? "Não foi possível atribuir o vendedor.",
        });
        return;
      }

      setPanel((prev) => ({
        ...prev,
        orders: prev.orders.map((item) =>
          item.id === payload.order!.id ? payload.order! : item,
        ),
      }));
      setFeedback({
        type: "success",
        text: payload.order.seller
          ? `Vendedor "${payload.order.seller.name}" atribuído ao Pedido ${order.publicCode}.`
          : `Vendedor removido do Pedido ${order.publicCode}.`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Falha de conexão ao atribuir vendedor.",
      });
    } finally {
      setBusyOrderId(null);
    }
  }

  const fetchPanel = useCallback(
    async (activeFilters: FilterState) => {
      setLoadingList(true);
      try {
        const qs = buildPanelQueryString(activeFilters);
        const url = `/api/organizador/campanhas/${panel.campaign.id}/pedidos${qs ? `?${qs}` : ""}`;
        const response = await fetch(url, { cache: "no-store" });
        const data = (await response.json()) as {
          panel?: PanelData;
          error?: { message?: string };
        };

        if (!response.ok || !data.panel) {
          setFeedback({
            type: "error",
            text: data.error?.message || "Não foi possível atualizar a lista de Pedidos.",
          });
          return;
        }
        setPanel(data.panel);
      } catch {
        setFeedback({
          type: "error",
          text: "Erro de conexão ao buscar os Pedidos da Campanha.",
        });
      } finally {
        setLoadingList(false);
      }
    },
    [panel.campaign.id],
  );

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void fetchPanel(filters);
    }, 220);
    return () => clearTimeout(timer);
  }, [filters, fetchPanel]);

  async function runOrderAction(
    order: OrganizerOrderItem,
    requestInit: { url: string; method: "POST" | "PATCH" | "DELETE"; body?: unknown },
    successMessage: string,
  ) {
    setBusyOrderId(order.id);
    setFeedback(null);
    try {
      const response = await fetch(requestInit.url, {
        method: requestInit.method,
        headers: requestInit.body ? { "Content-Type": "application/json" } : undefined,
        body: requestInit.body ? JSON.stringify(requestInit.body) : undefined,
      });

      const data = (await response.json()) as {
        error?: { message?: string };
      };

      if (!response.ok) {
        setFeedback({
          type: "error",
          text: data.error?.message || "Não foi possível concluir a operação no Pedido.",
        });
        await fetchPanel(filters);
        return;
      }

      setConfirmingCancelId(null);
      setConfirmingDeleteId(null);
      setFeedback({ type: "success", text: successMessage });
      await fetchPanel(filters);
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao atualizar o Pedido.",
      });
    } finally {
      setBusyOrderId(null);
    }
  }

  function handleSendWhatsapp(order: OrganizerOrderItem) {
    if (order.whatsappConfirmationUrl) {
      window.open(order.whatsappConfirmationUrl, "_blank", "noopener,noreferrer");
    }
    void runOrderAction(
      order,
      {
        url: `/api/organizador/pedidos/${order.id}/whatsapp`,
        method: "POST",
      },
      `Confirmação de WhatsApp registrada como enviada para ${order.participantName}.`,
    );
  }

  function handleToggleWhatsappStatus(order: OrganizerOrderItem) {
    const nextStatus: WhatsappDeliveryStatus =
      order.whatsappStatus === "SENT" ? "PENDING" : "SENT";
    const message =
      nextStatus === "SENT"
        ? `Pedido ${order.publicCode} marcado como WhatsApp enviado.`
        : `Pedido ${order.publicCode} voltou para Pendente no WhatsApp.`;

    void runOrderAction(
      order,
      {
        url: `/api/organizador/pedidos/${order.id}/whatsapp`,
        method: "PATCH",
        body: { status: nextStatus },
      },
      message,
    );
  }

  const { indicators, orders } = panel;
  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.status ||
      filters.paymentMethod ||
      filters.whatsappStatus,
  );

  return (
    <div className="space-y-6">
      {/* Indicadores financeiros e operacionais */}
      <section
        aria-label="Indicadores da Campanha"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-[#BBF7D0] bg-[#E8F5EC] p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#166534]">
            Arrecadado (Pago)
          </p>
          <p className="mt-2 tabular-nums text-2xl font-bold text-[#122620]">
            {formatCurrencyBrl(indicators.confirmedRevenueCents)}
          </p>
          <p className="mt-1 text-xs text-[#166534]">
            {indicators.counters.paid} Números pagos
          </p>
        </div>

        <div className="rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#B45309]">
            Pendente em Reservas
          </p>
          <p className="mt-2 tabular-nums text-2xl font-bold text-[#122620]">
            {formatCurrencyBrl(indicators.pendingReservedCents)}
          </p>
          <p className="mt-1 text-xs text-[#B45309]">
            {indicators.counters.reserved} Números reservados
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8E2] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5D56]">
            Números da Campanha
          </p>
          <p className="mt-2 tabular-nums text-2xl font-bold text-[#122620]">
            {indicators.counters.available}{" "}
            <span className="text-sm font-medium text-[#4B5D56]">
              livres de {indicators.counters.total}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#4B5D56]">
            {indicators.counters.paid} pagos • {indicators.counters.reserved} reservados
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setFilters({
              search: "",
              status: "PAID",
              paymentMethod: "",
              whatsappStatus: "PENDING",
            })
          }
          className="rounded-2xl border border-[#E2E8E2] bg-white p-5 text-left transition-colors hover:border-[#166534] hover:bg-[#F8F9F6]"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5D56]">
            WhatsApp Pendente
          </p>
          <p className="mt-2 tabular-nums text-2xl font-bold text-[#122620]">
            {indicators.pendingWhatsappCount}
          </p>
          <p className="mt-1 text-xs font-medium text-[#166534]">
            {indicators.pendingWhatsappCount > 0
              ? "Clique para filtrar fila de envio →"
              : "Todos os Pedidos Pagos avisados"}
          </p>
        </button>
      </section>

      {/* Sorteio, Registro de Ganhador e Exportação CSV */}
      <OrganizerCampaignDrawCard
        campaign={panel.campaign}
        onWinnerUpdated={() => void fetchPanel(filters)}
      />

      <CampaignSellersPodium
        campaignId={panel.campaign.id}
        canEdit={panel.campaign.canEdit}
        sellers={panel.sellers}
      />

      {/* Busca e filtros */}
      <section
        aria-label="Busca e filtros de Pedidos"
        className="rounded-2xl border border-[#E2E8E2] bg-white p-5"
      >
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label
              htmlFor="orders-search"
              className="mb-1 block text-xs font-semibold text-[#122620]"
            >
              Buscar Participante, WhatsApp ou Número
            </label>
            <input
              id="orders-search"
              type="search"
              value={filters.search}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, search: event.target.value }))
              }
              placeholder="Ex.: Maria, (11) 98888-7777, 007 ou PED..."
              className="w-full rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-3.5 py-2 text-sm text-[#122620] outline-none focus:border-[#166534] focus:bg-white"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="orders-status"
              className="mb-1 block text-xs font-semibold text-[#122620]"
            >
              Status do Pedido
            </label>
            <select
              id="orders-status"
              value={filters.status}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  status: event.target.value as FilterState["status"],
                }))
              }
              className="w-full rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-3 py-2 text-sm text-[#122620] outline-none focus:border-[#166534] focus:bg-white"
            >
              <option value="">Todos</option>
              <option value="RESERVED">Reservado</option>
              <option value="PAID">Pago</option>
              <option value="EXPIRED">Expirado</option>
              <option value="CANCELLED">Cancelado</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="orders-method"
              className="mb-1 block text-xs font-semibold text-[#122620]"
            >
              Pagamento
            </label>
            <select
              id="orders-method"
              value={filters.paymentMethod}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  paymentMethod: event.target.value as FilterState["paymentMethod"],
                }))
              }
              className="w-full rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-3 py-2 text-sm text-[#122620] outline-none focus:border-[#166534] focus:bg-white"
            >
              <option value="">Todos</option>
              <option value="PIX">Pix</option>
              <option value="CARD">Cartão</option>
              <option value="CASH">Dinheiro</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="orders-whatsapp"
              className="mb-1 block text-xs font-semibold text-[#122620]"
            >
              Confirmação WhatsApp
            </label>
            <select
              id="orders-whatsapp"
              value={filters.whatsappStatus}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  whatsappStatus: event.target.value as FilterState["whatsappStatus"],
                }))
              }
              className="w-full rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-3 py-2 text-sm text-[#122620] outline-none focus:border-[#166534] focus:bg-white"
            >
              <option value="">Todos</option>
              <option value="PENDING">Pendente</option>
              <option value="SENT">WhatsApp enviado</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4B5D56]">
          <span>
            Exibindo <strong className="text-[#122620]">{orders.length}</strong> de{" "}
            <strong className="text-[#122620]">{indicators.totalOrdersCount}</strong>{" "}
            Pedidos
            {loadingList ? " • Atualizando..." : ""}
          </span>

          <div className="flex items-center gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => setFilters(INITIAL_FILTERS)}
                className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-1.5 font-semibold text-[#122620] hover:bg-[#F8F9F6]"
              >
                Limpar filtros
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void fetchPanel(filters)}
              disabled={loadingList}
              className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-1.5 font-semibold text-[#122620] hover:bg-[#F8F9F6] disabled:opacity-50"
            >
              Atualizar
            </button>
          </div>
        </div>
      </section>

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
              : "border-[#BBF7D0] bg-[#E8F5EC] text-[#166534]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Lista de Pedidos */}
      {orders.length === 0 ? (
        <section className="rounded-2xl border border-[#E2E8E2] bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-[#122620]">
            {hasActiveFilters
              ? "Nenhum Pedido encontrado com os filtros aplicados"
              : "Nenhum Pedido registrado nesta Campanha ainda"}
          </h2>
          <p className="mt-1 text-sm text-[#4B5D56]">
            {hasActiveFilters
              ? "Tente limpar a busca ou alterar os filtros de status e pagamento."
              : "Assim que os Participantes escolherem Números, os Pedidos aparecerão aqui."}
          </p>
        </section>
      ) : (
        <section aria-label="Lista de Pedidos" className="space-y-4">
          {orders.map((order) => {
            const statusMeta = ORDER_STATUS_META[order.status];
            const whatsappMeta = WHATSAPP_STATUS_META[order.whatsappStatus];
            const isBusy = busyOrderId === order.id;

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-[#E2E8E2] bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#122620]">
                        {order.publicCode}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-[#E2E8E2] bg-[#F8F9F6] px-2.5 py-0.5 text-xs font-medium text-[#122620]">
                        {PAYMENT_METHOD_LABEL[order.paymentMethod]}
                      </span>
                      {order.status === "PAID" ? (
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${whatsappMeta.className}`}
                        >
                          {whatsappMeta.label}
                        </span>
                      ) : null}
                    </div>

                    <h3 className="mt-2 text-lg font-bold text-[#122620]">
                      {order.participantName}
                    </h3>
                    <p className="mt-0.5 text-sm text-[#4B5D56]">
                      WhatsApp:{" "}
                      <span className="font-medium text-[#122620]">
                        {formatWhatsappDisplay(order.participantWhatsapp)}
                      </span>
                      {order.participantEmail ? ` • ${order.participantEmail}` : ""}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="tabular-nums text-xl font-bold text-[#166534]">
                      {formatCurrencyBrl(order.totalCents)}
                    </p>
                    <p className="text-xs text-[#4B5D56]">
                      {order.quantity}{" "}
                      {order.quantity === 1 ? "Número" : "Números"}
                    </p>
                  </div>
                </div>

                {/* Números do Pedido */}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {order.numbers.map((item) => (
                    <span
                      key={item.number}
                      className="rounded-lg border border-[#E2E8E2] bg-[#F8F9F6] px-2.5 py-1 font-mono text-xs font-semibold text-[#122620]"
                    >
                      {item.label}
                    </span>
                  ))}
                </div>

                {/* Metadados e ações */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8E2] pt-4">
                  <div className="space-y-0.5 text-xs text-[#4B5D56]">
                    <p>Criado em {formatDateTimeBr(order.createdAt)}</p>
                    {order.status === "RESERVED" ? (
                      <p>Reserva expira em {formatDateTimeBr(order.expiresAt)}</p>
                    ) : null}
                    {order.status === "PAID" && order.paidAt ? (
                      <p>
                        Pago em {formatDateTimeBr(order.paidAt)}
                        {order.confirmedByOrganizer
                          ? ` • Confirmado por ${order.confirmedByOrganizer.name}`
                          : ""}
                      </p>
                    ) : null}
                    {order.status === "PAID" && order.whatsappSentAt ? (
                      <p>
                        WhatsApp enviado em {formatDateTimeBr(order.whatsappSentAt)}
                      </p>
                    ) : null}
                    {panel.campaign.canEdit && panel.sellers.length > 0 ? (
                      <div className="mt-1.5 flex items-center gap-2">
                        <label
                          htmlFor={`seller-select-${order.id}`}
                          className="font-medium text-[#122620]"
                        >
                          Vendedor:
                        </label>
                        <select
                          id={`seller-select-${order.id}`}
                          disabled={busyOrderId === order.id}
                          value={order.seller?.id ?? ""}
                          onChange={(event) =>
                            handleAssignSeller(order, event.target.value)
                          }
                          className="rounded-lg border border-[#DCE3DC] bg-white px-2.5 py-1 text-xs text-[#122620]"
                        >
                          <option value="">Sem vendedor</option>
                          {panel.sellers.map((seller) => (
                            <option key={seller.id} value={seller.id}>
                              {seller.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : order.seller ? (
                      <p>Vendedor: {order.seller.name}</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {order.status === "RESERVED" ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runOrderAction(
                              order,
                              {
                                url: `/api/organizador/pedidos/${order.id}/confirmar`,
                                method: "POST",
                              },
                              `Pagamento do Pedido ${order.publicCode} confirmado com sucesso!`,
                            )
                          }
                          className="rounded-xl bg-[#166534] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#14532D] disabled:opacity-50"
                        >
                          {isBusy ? "Confirmando..." : "Confirmar pagamento"}
                        </button>

                        {confirmingCancelId === order.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runOrderAction(
                                  order,
                                  {
                                    url: `/api/organizador/pedidos/${order.id}/cancelar`,
                                    method: "POST",
                                  },
                                  `Reserva ${order.publicCode} cancelada e Números liberados.`,
                                )
                              }
                              className="rounded-xl bg-[#991B1B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-50"
                            >
                              Confirmar cancelamento
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmingCancelId(null)}
                              className="rounded-xl border border-[#E2E8E2] bg-white px-3 py-2 text-xs font-semibold text-[#4B5D56] hover:bg-[#F8F9F6]"
                            >
                              Voltar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setConfirmingDeleteId(null);
                              setConfirmingCancelId(order.id);
                            }}
                            className="rounded-xl border border-[#FECACA] bg-white px-3.5 py-2 text-xs font-semibold text-[#991B1B] transition-colors hover:bg-[#FEF2F2] disabled:opacity-50"
                          >
                            Cancelar Reserva
                          </button>
                        )}
                      </>
                    ) : null}

                    {order.status === "EXPIRED" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runOrderAction(
                            order,
                            {
                              url: `/api/organizador/pedidos/${order.id}/confirmar`,
                              method: "POST",
                            },
                            `Pedido ${order.publicCode} reativado e confirmado com sucesso!`,
                          )
                        }
                        className="rounded-xl border border-[#166534] bg-white px-4 py-2 text-xs font-semibold text-[#166534] transition-colors hover:bg-[#E8F5EC] disabled:opacity-50"
                      >
                        {isBusy ? "Verificando..." : "Reativar e confirmar"}
                      </button>
                    ) : null}

                    {order.status === "PAID" ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSendWhatsapp(order)}
                          className="rounded-xl bg-[#166534] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#14532D] disabled:opacity-50"
                        >
                          Enviar confirmação no WhatsApp
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleWhatsappStatus(order)}
                          className="rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2 text-xs font-semibold text-[#122620] transition-colors hover:bg-[#F8F9F6] disabled:opacity-50"
                        >
                          {order.whatsappStatus === "SENT"
                            ? "Marcar como Pendente"
                            : "Marcar como WhatsApp enviado"}
                        </button>

                        <Link
                          href={`/pedidos/${order.publicCode}`}
                          target="_blank"
                          className="rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-3.5 py-2 text-xs font-semibold text-[#122620] transition-colors hover:bg-white"
                        >
                          Ver Comprovante
                        </Link>
                      </>
                    ) : null}

                    {confirmingDeleteId === order.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runOrderAction(
                              order,
                              {
                                url: `/api/organizador/pedidos/${order.id}`,
                                method: "DELETE",
                              },
                              `Pedido ${order.publicCode} excluído permanentemente e Números liberados.`,
                            )
                          }
                          className="rounded-xl bg-[#991B1B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-50"
                        >
                          {isBusy ? "Excluindo..." : "Confirmar exclusão"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmingDeleteId(null)}
                          className="rounded-xl border border-[#E2E8E2] bg-white px-3 py-2 text-xs font-semibold text-[#4B5D56] hover:bg-[#F8F9F6]"
                        >
                          Voltar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setConfirmingCancelId(null);
                          setConfirmingDeleteId(order.id);
                        }}
                        className="rounded-xl border border-[#FECACA] bg-white px-3.5 py-2 text-xs font-semibold text-[#991B1B] transition-colors hover:bg-[#FEF2F2] disabled:opacity-50"
                      >
                        Excluir Pedido
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
