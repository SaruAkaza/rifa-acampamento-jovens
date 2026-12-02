"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatCurrencyBrl, type PublicOrderDetail } from "@/core/client";
import {
  ORDER_STATUS_BADGE,
  PAYMENT_METHOD_LABEL,
  formatDateTimePtBr,
} from "@/lib/order-presentation";

interface OrderDetailViewProps {
  initialOrder: PublicOrderDetail;
  simulatorEnabled?: boolean;
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function OrderDetailView({
  initialOrder,
  simulatorEnabled = false,
}: OrderDetailViewProps) {
  const [order, setOrder] = useState<PublicOrderDetail>(initialOrder);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedPix, setCopiedPix] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [simulatorError, setSimulatorError] = useState<string | null>(null);

  const refreshOrder = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/pedidos/${encodeURIComponent(order.publicCode)}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        return;
      }
      const next = (await response.json()) as PublicOrderDetail;
      setOrder(next);
    } catch {
      // Ignore transient network errors while polling order status.
    }
  }, [order.publicCode]);

  useEffect(() => {
    if (order.status !== "RESERVED") {
      return;
    }

    const expiresAtMs = new Date(order.expiresAt).getTime();
    let triggeredExpiryRefresh = false;

    const tickId = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= expiresAtMs && !triggeredExpiryRefresh) {
        triggeredExpiryRefresh = true;
        void refreshOrder();
      }
    }, 1000);

    const pollId = window.setInterval(() => {
      void refreshOrder();
    }, 5_000);

    function handleVisibilityOrFocus() {
      if (document.visibilityState === "visible") {
        void refreshOrder();
      }
    }

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(tickId);
      window.clearInterval(pollId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [order.expiresAt, order.status, refreshOrder]);

  async function handleCopyPixCode() {
    if (!order.pixCopyPaste) {
      return;
    }
    try {
      await navigator.clipboard.writeText(order.pixCopyPaste);
      setCopiedPix(true);
      window.setTimeout(() => setCopiedPix(false), 3000);
    } catch {
      // Fallback not needed if user copies manually from the selectable code box.
    }
  }

  async function handleCopyReceipt() {
    if (!order.receipt) {
      return;
    }
    try {
      await navigator.clipboard.writeText(order.receipt.shareText);
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 3000);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  async function handleSimulatePayment() {
    setSimulating(true);
    setSimulatorError(null);
    try {
      const response = await fetch(
        `/api/pedidos/${encodeURIComponent(order.publicCode)}/simular-pagamento`,
        { method: "POST" },
      );
      const payload = (await response.json().catch(() => null)) as
        | (PublicOrderDetail & { error?: { message?: string } })
        | null;

      if (
        !response.ok ||
        !payload ||
        ("error" in payload && !("publicCode" in payload))
      ) {
        setSimulatorError(
          payload?.error?.message ??
            "Não foi possível simular a aprovação do pagamento.",
        );
        return;
      }

      setOrder(payload);
    } catch {
      setSimulatorError(
        "Falha de conexão ao simular o pagamento. Tente novamente.",
      );
    } finally {
      setSimulating(false);
    }
  }

  const badge = ORDER_STATUS_BADGE[order.status];
  const remainingMs = Math.max(0, new Date(order.expiresAt).getTime() - nowMs);
  const formattedDeadline = formatDateTimePtBr(order.expiresAt);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6">
        <Link
          href={`/campanhas/${encodeURIComponent(order.campaignSlug)}`}
          className="inline-flex items-center rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#4C6057] transition-colors hover:bg-white hover:text-[#0F231B]"
        >
          ← Voltar à campanha
        </Link>
      </div>

      <section className="ticket-card overflow-hidden p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold text-[#4C6057]">
              Pedido {order.publicCode}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F231B] sm:text-3xl">
              {order.campaignTitle}
            </h1>
            <p className="mt-1 text-sm text-[#4C6057]">
              Participante:{" "}
              <strong className="font-semibold text-[#0F231B]">
                {order.participantName}
              </strong>
            </p>
          </div>

          <span
            className={`inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-semibold ${badge.className}`}
          >
            {badge.label}
          </span>
        </div>

        <div className="ticket-perforation -mx-6 my-6 sm:-mx-8" aria-hidden="true" />

        {/* Resumo dos Números e Valor */}
        <div className="grid gap-4 rounded-2xl border border-[#DCE3DC] bg-[#F4F6F3] p-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-[#4C6057]">
              Números do pedido ({order.quantity})
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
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

          <div className="flex flex-col justify-between sm:text-right">
            <div>
              <p className="text-xs font-medium text-[#4C6057]">Valor total</p>
              <p className="font-mono tabular-nums mt-1 text-2xl font-bold text-[#146C43]">
                {formatCurrencyBrl(order.totalCents)}
              </p>
              {order.cardFeeCents > 0 ? (
                <p className="mt-0.5 text-xs text-[#4C6057]">
                  Subtotal {formatCurrencyBrl(order.subtotalCents)} + taxa cartão{" "}
                  {formatCurrencyBrl(order.cardFeeCents)}
                </p>
              ) : null}
            </div>
            <p className="mt-2 text-xs text-[#4C6057]">
              Pagamento:{" "}
              <strong className="text-[#0F231B]">
                {PAYMENT_METHOD_LABEL[order.paymentMethod]}
              </strong>
            </p>
          </div>
        </div>

        {/* Contagem e prazo de expiração enquanto Reserva estiver ativa */}
        {order.status === "RESERVED" ? (
          <div
            role="status"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/60 bg-[#FEF3C7] px-4 py-3.5 text-sm text-[#92400E]"
          >
            <div>
              <span className="font-semibold">Prazo limite da Reserva:</span>{" "}
              <span className="tabular-nums font-medium">{formattedDeadline}</span>
            </div>
            <div className="tabular-nums rounded-xl bg-white/80 px-3 py-1 text-sm font-bold text-[#92400E]">
              Expira em {formatCountdown(remainingMs)}
            </div>
          </div>
        ) : null}

        {/* Instruções Pix Estático */}
        {order.status === "RESERVED" && order.paymentMethod === "PIX" ? (
          <div className="mt-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#122620]">
                Pague com Pix para garantir seus Números
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#4B5D56]">
                Escaneie o QR Code no aplicativo do seu banco ou use o Pix Copia e
                Cola. O valor exato de{" "}
                <strong className="text-[#122620]">
                  {formatCurrencyBrl(order.totalCents)}
                </strong>{" "}
                já está preenchido no código. Seus Números ficam reservados até{" "}
                <strong className="text-[#122620]">{formattedDeadline}</strong>{" "}
                aguardando a confirmação do pagamento.
              </p>
            </div>

            {order.pixQrCodeDataUrl ? (
              <div className="flex flex-col items-center rounded-2xl border border-[#E2E8E2] bg-white p-5">
                <img
                  src={order.pixQrCodeDataUrl}
                  alt="QR Code Pix escaneável do Pedido"
                  width={240}
                  height={240}
                  className="h-60 w-60 rounded-xl border border-[#E2E8E2] bg-white p-2"
                />
              </div>
            ) : null}

            {order.pixCopyPaste ? (
              <div className="space-y-2.5">
                <label
                  htmlFor="pix-copy-paste-field"
                  className="block text-sm font-semibold text-[#122620]"
                >
                  Pix Copia e Cola (BR Code oficial)
                </label>
                <textarea
                  id="pix-copy-paste-field"
                  readOnly
                  rows={3}
                  value={order.pixCopyPaste}
                  onFocus={(event) => event.currentTarget.select()}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9F6] p-3 font-mono text-xs leading-relaxed text-[#122620] focus:border-[#166534] focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyPixCode()}
                    className="min-h-11 rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D]"
                  >
                    Copiar código Pix
                  </button>
                  {copiedPix ? (
                    <span
                      role="status"
                      className="text-sm font-semibold text-[#166534]"
                    >
                      Código Pix copiado!
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Checkout Pro do Mercado Pago (Cartão) */}
        {order.status === "RESERVED" && order.paymentMethod === "CARD" ? (
          <div className="mt-6 rounded-2xl border border-[#0284C7]/30 bg-[#F0F9FF] p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#122620]">
              Pague com Cartão no Mercado Pago
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5D56]">
              Finalize o pagamento seguro de{" "}
              <strong className="text-[#122620]">
                {formatCurrencyBrl(order.totalCents)}
              </strong>{" "}
              (em até{" "}
              <strong className="text-[#122620]">
                {order.cardMaxInstallments}x
              </strong>
              ) diretamente no Checkout Pro do Mercado Pago. Após a aprovação, você
              retornará para esta página e seu{" "}
              <strong className="text-[#122620]">Comprovante</strong> será
              exibido automaticamente.
            </p>
            {order.checkoutUrl ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href={order.checkoutUrl}
                  className="inline-flex min-h-11 items-center rounded-xl bg-[#166534] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D]"
                >
                  Pagar com Cartão no Mercado Pago
                </a>
                <button
                  type="button"
                  onClick={() => void refreshOrder()}
                  className="inline-flex min-h-11 items-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold text-[#122620] hover:bg-[#F8F9F6]"
                >
                  Já paguei, atualizar status
                </button>
              </div>
            ) : (
              <p className="mt-3 text-xs font-medium text-[#991B1B]">
                O link do Checkout Pro não está disponível para este Pedido.
              </p>
            )}
          </div>
        ) : null}

        {/* Instruções Dinheiro */}
        {order.status === "RESERVED" && order.paymentMethod === "CASH" ? (
          <div className="mt-6 rounded-2xl border border-[#E2E8E2] bg-[#F8F9F6] p-5">
            <h2 className="text-lg font-bold text-[#122620]">
              Acerto presencial em Dinheiro com o Organizador
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5D56]">
              Seus Números estão reservados temporariamente até{" "}
              <strong className="text-[#122620]">{formattedDeadline}</strong>.
              Procure o <strong className="text-[#122620]">Organizador</strong> da
              Campanha, informe o código{" "}
              <strong className="font-mono text-[#122620]">
                {order.publicCode}
              </strong>{" "}
              e realize o pagamento de{" "}
              <strong className="text-[#122620]">
                {formatCurrencyBrl(order.totalCents)}
              </strong>{" "}
              antes do vencimento para garantir seus Números.
            </p>
          </div>
        ) : null}

        {/* Reserva expirada */}
        {order.status === "EXPIRED" ? (
          <div className="mt-6 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] p-5">
            <h2 className="text-lg font-bold text-[#991B1B]">
              Prazo de Reserva expirado
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#7F1D1D]">
              O prazo limite ({formattedDeadline}) venceu sem confirmação de
              pagamento. Os Números deste Pedido voltaram automaticamente para{" "}
              <strong>Disponível</strong> na grade da Campanha.
            </p>
            <div className="mt-4">
              <Link
                href={`/campanhas/${encodeURIComponent(order.campaignSlug)}`}
                className="inline-flex min-h-11 items-center rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D]"
              >
                Escolher Números novamente
              </Link>
            </div>
          </div>
        ) : null}

        {/* Pedido cancelado */}
        {order.status === "CANCELLED" ? (
          <div className="mt-6 rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-5">
            <h2 className="text-lg font-bold text-[#334155]">
              Pedido cancelado
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              Este Pedido foi cancelado e os Números voltaram para{" "}
              <strong>Disponível</strong> na grade da Campanha.
            </p>
            <div className="mt-4">
              <Link
                href={`/campanhas/${encodeURIComponent(order.campaignSlug)}`}
                className="inline-flex min-h-11 items-center rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D]"
              >
                Escolher Números novamente
              </Link>
            </div>
          </div>
        ) : null}

        {/* Comprovante de Pedido Pago */}
        {order.status === "PAID" && order.receipt ? (
          <div
            aria-label="Comprovante do Pedido pago"
            className="mt-6 rounded-2xl border border-[#146C43]/30 bg-[#E6F4EC] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0F5434]">
                Comprovante de participação confirmado
              </h2>
              <span className="rounded-full border border-[#146C43]/20 bg-white px-3 py-1 text-xs font-semibold text-[#146C43]">
                Pagamento aprovado
              </span>
            </div>

            <dl className="mt-4 grid gap-3 rounded-xl border border-dashed border-[#146C43]/30 bg-white p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-[#4C6057]">Participante</dt>
                <dd className="mt-0.5 font-semibold text-[#0F231B]">
                  {order.receipt.participantName}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#4C6057]">Campanha</dt>
                <dd className="mt-0.5 font-semibold text-[#0F231B]">
                  {order.receipt.campaignTitle}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#4C6057]">
                  Números garantidos
                </dt>
                <dd className="font-mono tabular-nums mt-0.5 font-semibold text-[#146C43]">
                  {order.receipt.numbers.join(", ")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#4C6057]">Valor pago</dt>
                <dd className="font-mono tabular-nums mt-0.5 font-bold text-[#146C43]">
                  {formatCurrencyBrl(order.receipt.totalCents)}
                </dd>
              </div>
              <div className="sm:col-span-2 border-t border-dashed border-[#DCE3DC] pt-3">
                <dt className="text-xs font-medium text-[#4C6057]">
                  Confirmado em
                </dt>
                <dd className="tabular-nums mt-0.5 font-medium text-[#0F231B]">
                  {formatDateTimePtBr(order.receipt.paidAt)} · Pedido{" "}
                  <span className="font-mono font-semibold">{order.receipt.publicCode}</span>
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCopyReceipt()}
                className="min-h-11 rounded-xl border border-[#146C43] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F5434] transition-colors hover:bg-[#F4F6F3]"
              >
                Copiar Comprovante
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(order.receipt.shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-xl bg-[#146C43] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434]"
              >
                Compartilhar no WhatsApp
              </a>
              <Link
                href="/meus-numeros"
                className="inline-flex min-h-11 items-center rounded-xl px-3 py-2 text-sm font-semibold text-[#0F5434] hover:underline"
              >
                Ver em Meus Números
              </Link>
              {copiedReceipt ? (
                <span
                  role="status"
                  className="text-sm font-semibold text-[#0F5434]"
                >
                  Comprovante copiado!
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Simulador Local (visível exclusivamente fora de produção) */}
        {simulatorEnabled && order.status === "RESERVED" ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#0284C7] bg-[#F0F9FF] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#0369A1]">
                  Ambiente local de desenvolvimento
                </p>
                <h2 className="mt-1 text-base font-bold text-[#0C4A6E]">
                  Simulador Local de Pagamento
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#0369A1]">
                  Disponível apenas em testes locais. Aprova o pedido na hora sem
                  movimentar dinheiro real.
                </p>
              </div>
              <button
                type="button"
                disabled={simulating}
                onClick={() => void handleSimulatePayment()}
                className="min-h-11 rounded-xl bg-[#0284C7] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {simulating
                  ? "Aprovando..."
                  : "Aprovar pagamento (Simulador Local)"}
              </button>
            </div>
            {simulatorError ? (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-white/80 px-3 py-2 text-xs font-semibold text-[#991B1B]"
              >
                {simulatorError}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>
    </main>
  );
}
