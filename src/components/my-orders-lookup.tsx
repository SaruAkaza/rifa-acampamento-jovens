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
        className="ticket-card p-6 sm:p-8"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="meus-numeros-whatsapp"
              className="block text-sm font-semibold text-[#0F231B]"
            >
              WhatsApp usado no pedido (com DDD)
            </label>
            <p className="mt-1 text-xs text-[#4C6057]">
              Digite o mesmo telefone informado na reserva para listar seus pedidos.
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
                className="min-h-12 flex-1 rounded-xl border border-[#B8C7BC] bg-[#F4F6F3] px-4 py-2.5 text-base text-[#0F231B] placeholder:text-[#4C6057]/70 focus:border-[#146C43] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="min-h-12 rounded-xl bg-[#146C43] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Buscando..." : "Buscar meus números"}
              </button>
            </div>
          </div>

          {initialCampaignSlug ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#4C6057]">
              <input
                type="checkbox"
                checked={filterByCampaign}
                onChange={(event) => setFilterByCampaign(event.target.checked)}
                className="h-4 w-4 rounded border-[#B8C7BC] text-[#146C43] focus:ring-[#146C43]"
              />
              <span>
                Filtrar apenas pedidos da campanha{" "}
                <strong className="font-semibold text-[#0F231B]">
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
          <section className="ticket-card p-8 text-center">
            <h2 className="text-lg font-bold text-[#0F231B]">
              Nenhum pedido encontrado para este WhatsApp.
            </h2>
            <p className="mt-2 text-sm text-[#4C6057]">
              Confira se o número com DDD está igual ao informado na reserva ou veja as
              campanhas ativas para escolher seus números.
            </p>
            <div className="mt-5">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-xl bg-[#146C43] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434]"
              >
                Ver campanhas ativas
              </Link>
            </div>
          </section>
        ) : (
          <section aria-label="Pedidos encontrados" className="space-y-4">
            <p className="text-sm font-medium text-[#4C6057]">
              {orders.length === 1
                ? "1 pedido encontrado"
                : `${orders.length} pedidos encontrados`}
            </p>

            {orders.map((order) => {
              const badge = ORDER_STATUS_BADGE[order.status];
              return (
                <article
                  key={order.publicCode}
                  className="ticket-card overflow-hidden p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#4C6057]">
                        Pedido {order.publicCode}
                      </p>
                      <h2 className="mt-1 text-xl font-bold text-[#0F231B]">
                        {order.campaignTitle}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#4C6057]">
                        Participante:{" "}
                        <strong className="text-[#0F231B]">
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

                  <div className="ticket-perforation -mx-6 my-5" aria-hidden="true" />

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-[#4C6057]">
                        Números ({order.quantity})
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {order.numbers.map((item) => (
                          <span
                            key={item.number}
                            className="font-mono tabular-nums rounded-lg border border-[#146C43]/25 bg-[#E6F4EC] px-2.5 py-1 text-xs font-semibold text-[#0F5434]"
                          >
                            {item.label}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-xs font-medium text-[#4C6057]">
                        {PAYMENT_METHOD_LABEL[order.paymentMethod]}
                      </p>
                      <p className="font-mono tabular-nums text-xl font-bold text-[#146C43]">
                        {formatCurrencyBrl(order.totalCents)}
                      </p>
                      {order.status === "PAID" && order.paidAt ? (
                        <p className="mt-0.5 text-xs text-[#4C6057]">
                          Pago em {formatDateTimePtBr(order.paidAt)}
                        </p>
                      ) : order.status === "RESERVED" ? (
                        <p className="mt-0.5 text-xs text-[#C26A0A]">
                          Expira em {formatDateTimePtBr(order.expiresAt)}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE3DC] pt-4">
                    <Link
                      href={`/campanhas/${encodeURIComponent(order.campaignSlug)}`}
                      className="text-sm font-medium text-[#4C6057] hover:text-[#0F231B]"
                    >
                      Ir para a campanha
                    </Link>
                    <Link
                      href={`/pedidos/${encodeURIComponent(order.publicCode)}`}
                      className="inline-flex min-h-11 items-center rounded-xl bg-[#146C43] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434]"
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
