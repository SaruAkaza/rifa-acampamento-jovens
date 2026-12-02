"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  formatCurrencyBrl,
  type PublicOrderDetail,
} from "@/core/client";
import {
  ORDER_STATUS_BADGE,
  PAYMENT_METHOD_LABEL,
  formatDateTimePtBr,
} from "@/lib/order-presentation";

interface MyOrdersLookupProps {
  initialCampaignSlug?: string | null;
}

function getActionLabel(order: PublicOrderDetail): string {
  if (order.status === "PAID") {
    return "Ver Comprovante";
  }
  if (order.status === "RESERVED") {
    if (order.paymentMethod === "PIX") {
      return "Abrir QR Code / Copia e Cola";
    }
    if (order.paymentMethod === "CARD") {
      return "Pagar com Cartão";
    }
    return "Ver instruções da Reserva";
  }
  return "Ver detalhes";
}

export function MyOrdersLookup({ initialCampaignSlug = null }: MyOrdersLookupProps) {
  const [whatsapp, setWhatsapp] = useState("");
  const [filterByCampaign, setFilterByCampaign] = useState(
    Boolean(initialCampaignSlug),
  );
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [orders, setOrders] = useState<PublicOrderDetail[] | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/meus-numeros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          whatsapp,
          campaignSlug:
            filterByCampaign && initialCampaignSlug ? initialCampaignSlug : null,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | { orders?: PublicOrderDetail[]; error?: { message?: string } }
        | null;

      if (!response.ok) {
        setOrders(null);
        setErrorMessage(
          payload?.error?.message ??
            "Não foi possível consultar seus Pedidos agora.",
        );
        return;
      }

      setOrders(payload?.orders ?? []);
    } catch {
      setOrders(null);
      setErrorMessage(
        "Falha de conexão ao consultar seus Pedidos. Tente novamente.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="rounded-3xl border border-[#E2E8E2] bg-white p-6 shadow-xs sm:p-8"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="meus-numeros-whatsapp"
              className="block text-sm font-semibold text-[#122620]"
            >
              WhatsApp usado no Pedido (com DDD)
            </label>
            <p className="mt-1 text-xs text-[#4B5D56]">
              Informe apenas o telefone informado no fechamento para localizar
              suas Reservas ativas e Comprovantes.
            </p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                id="meus-numeros-whatsapp"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                placeholder="(11) 98765-4321"
                value={whatsapp}
                onChange={(event) => setWhatsapp(event.target.value)}
                className="min-h-12 flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8F9F6] px-4 py-2.5 text-base text-[#122620] placeholder:text-[#64748B] focus:border-[#166534] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="min-h-12 rounded-xl bg-[#166534] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Buscando..." : "Buscar Meus Números"}
              </button>
            </div>
          </div>

          {initialCampaignSlug ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#4B5D56]">
              <input
                type="checkbox"
                checked={filterByCampaign}
                onChange={(event) => setFilterByCampaign(event.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#166534] focus:ring-[#166534]"
              />
              <span>
                Filtrar apenas Pedidos da Campanha{" "}
                <strong className="font-semibold text-[#122620]">
                  {initialCampaignSlug}
                </strong>
              </span>
            </label>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
            >
              {errorMessage}
            </div>
          ) : null}
        </div>
      </form>

      {orders !== null ? (
        orders.length === 0 ? (
          <section className="rounded-3xl border border-[#E2E8E2] bg-white p-8 text-center shadow-xs">
            <h2 className="text-lg font-bold text-[#122620]">
              Nenhum Pedido encontrado para este WhatsApp.
            </h2>
            <p className="mt-2 text-sm text-[#4B5D56]">
              Confira se o número com DDD está igual ao informado na Reserva ou
              explore as Campanhas ativas para escolher seus Números.
            </p>
            <div className="mt-5">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D]"
              >
                Ver Campanhas ativas
              </Link>
            </div>
          </section>
        ) : (
          <section aria-label="Pedidos encontrados" className="space-y-4">
            <p className="text-sm font-medium text-[#4B5D56]">
              {orders.length === 1
                ? "1 Pedido encontrado"
                : `${orders.length} Pedidos encontrados`}
            </p>

            {orders.map((order) => {
              const badge = ORDER_STATUS_BADGE[order.status];
              return (
                <article
                  key={order.publicCode}
                  className="rounded-3xl border border-[#E2E8E2] bg-white p-6 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8E2] pb-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5D56]">
                        Pedido {order.publicCode}
                      </p>
                      <h2 className="mt-1 text-xl font-bold text-[#122620]">
                        {order.campaignTitle}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#4B5D56]">
                        Participante:{" "}
                        <strong className="text-[#122620]">
                          {order.participantName}
                        </strong>{" "}
                        · Criado em {formatDateTimePtBr(order.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-[#4B5D56]">
                        Números ({order.quantity})
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {order.numbers.map((item) => (
                          <span
                            key={item.number}
                            className="tabular-nums rounded-lg border border-[#166534]/25 bg-[#E8F5EC] px-2.5 py-1 text-xs font-semibold text-[#166534]"
                          >
                            {item.label}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-xs font-medium text-[#4B5D56]">
                        {PAYMENT_METHOD_LABEL[order.paymentMethod]}
                      </p>
                      <p className="tabular-nums text-xl font-bold text-[#166534]">
                        {formatCurrencyBrl(order.totalCents)}
                      </p>
                      {order.status === "PAID" && order.paidAt ? (
                        <p className="mt-0.5 text-xs text-[#4B5D56]">
                          Pago em {formatDateTimePtBr(order.paidAt)}
                        </p>
                      ) : order.status === "RESERVED" ? (
                        <p className="mt-0.5 text-xs text-[#92400E]">
                          Expira em {formatDateTimePtBr(order.expiresAt)}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8E2] pt-4">
                    <Link
                      href={`/campanhas/${encodeURIComponent(order.campaignSlug)}`}
                      className="text-sm font-medium text-[#4B5D56] hover:text-[#122620]"
                    >
                      Ir para a Campanha
                    </Link>
                    <Link
                      href={`/pedidos/${encodeURIComponent(order.publicCode)}`}
                      className="inline-flex min-h-11 items-center rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D]"
                    >
                      {getActionLabel(order)}
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        )
      ) : null}
    </div>
  );
}
