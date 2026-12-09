"use client";

import { useEffect, useState } from "react";
import {
  calculateCardFeeCents,
  formatBasisPointsPercent,
  formatCurrencyBrl,
  formatNumberLabel,
  type PaymentMethod,
  type PublicOrderDetail,
  type SelectedNumberItem,
} from "@/core/client";

interface OrderCheckoutDialogProps {
  isOpen: boolean;
  campaignSlug: string;
  totalNumbers: number;
  selectedItems: SelectedNumberItem[];
  totalCents: number;
  reservationExpirationMinutes: number;
  acceptsCash: boolean;
  acceptsCard: boolean;
  cardFeeBasisPoints: number;
  cardMaxInstallments: number;
  sellerCode?: string | null;
  onClose: () => void;
  onSuccess: (order: PublicOrderDetail) => void;
  onUnavailableConflict: (unavailableNumbers: number[], conflictMessage: string) => void;
}

export function OrderCheckoutDialog({
  isOpen,
  campaignSlug,
  totalNumbers,
  selectedItems,
  totalCents,
  reservationExpirationMinutes,
  acceptsCash,
  acceptsCard,
  cardFeeBasisPoints,
  cardMaxInstallments,
  sellerCode,
  onClose,
  onSuccess,
  onUnavailableConflict,
}: OrderCheckoutDialogProps) {
  const [participantName, setParticipantName] = useState("");
  const [participantWhatsapp, setParticipantWhatsapp] = useState("");
  const [participantEmail, setParticipantEmail] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("PIX");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const previewCardFeeCents = acceptsCard
    ? calculateCardFeeCents(totalCents, cardFeeBasisPoints)
    : 0;
  const activeCardFeeCents = paymentMethod === "CARD" ? previewCardFeeCents : 0;
  const finalTotalCents = totalCents + activeCardFeeCents;

  useEffect(() => {
    if (
      (!acceptsCash && paymentMethod === "CASH") ||
      (!acceptsCard && paymentMethod === "CARD")
    ) {
      setPaymentMethod("PIX");
    }
  }, [acceptsCard, acceptsCash, paymentMethod]);

  useEffect(() => {
    if (!isOpen) {
      setErrorMessage(null);
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) {
    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedItems.length === 0 || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const effectiveMethod: PaymentMethod =
      (paymentMethod === "CASH" && !acceptsCash) ||
      (paymentMethod === "CARD" && !acceptsCard)
        ? "PIX"
        : paymentMethod;

    try {
      const response = await fetch(
        `/api/campanhas/${encodeURIComponent(campaignSlug)}/pedidos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            numbers: selectedItems.map((item) => item.number),
            participantName,
            participantWhatsapp,
            participantEmail: participantEmail.trim() || null,
            paymentMethod: effectiveMethod,
            sellerCode: sellerCode || null,
          }),
        },
      );

      const payload = (await response.json()) as
        | PublicOrderDetail
        | { error?: { code?: string; message?: string; unavailableNumbers?: number[] } };

      if (!response.ok || !("publicCode" in payload)) {
        const errorInfo = "error" in payload ? payload.error : undefined;
        const unavailable = errorInfo?.unavailableNumbers;

        if (
          errorInfo?.code === "NUMBERS_UNAVAILABLE" &&
          unavailable &&
          unavailable.length > 0
        ) {
          const labels = unavailable
            .map((value) => formatNumberLabel(value, totalNumbers))
            .join(", ");
          const conflictMessage = `Os Números ${labels} acabaram de ficar indisponíveis e foram removidos da sua seleção. Revise os Números restantes antes de confirmar.`;
          setErrorMessage(conflictMessage);
          onUnavailableConflict(unavailable, conflictMessage);
          return;
        }

        setErrorMessage(
          errorInfo?.message ?? "Não foi possível confirmar sua Reserva. Verifique os dados.",
        );
        return;
      }

      onSuccess(payload);
    } catch {
      setErrorMessage("Erro de conexão ao confirmar o Pedido. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#122620]/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="presentation"
      onClick={() => {
        if (!isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-dialog-title"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E2E8E2] bg-white p-6 shadow-2xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="checkout-dialog-title"
              className="text-xl font-bold text-[#122620]"
            >
              Finalizar Pedido
            </h2>
            <p className="mt-1 text-sm text-[#4B5D56]">
              Sua Reserva garante os Números por{" "}
              <strong className="text-[#122620]">
                {reservationExpirationMinutes} minutos
              </strong>{" "}
              enquanto o pagamento é realizado.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Fechar janela de fechamento do Pedido"
            className="rounded-xl border border-[#E2E8E2] px-3 py-1.5 text-sm font-medium text-[#4B5D56] hover:bg-[#F8F9F6] hover:text-[#122620] disabled:opacity-50"
          >
            Fechar
          </button>
        </div>

        {/* Resumo dos Números escolhidos */}
        <div className="mt-5 rounded-2xl border border-[#E2E8E2] bg-[#F8F9F6] p-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-[#4B5D56]">
              Números selecionados ({selectedItems.length})
            </span>
            <span className="tabular-nums text-lg font-bold text-[#166534]">
              {formatCurrencyBrl(finalTotalCents)}
            </span>
          </div>
          {activeCardFeeCents > 0 ? (
            <p className="mt-1 text-right text-xs text-[#4B5D56]">
              Subtotal {formatCurrencyBrl(totalCents)} + taxa do cartão (
              {formatBasisPointsPercent(cardFeeBasisPoints)}):{" "}
              <strong className="text-[#122620]">
                {formatCurrencyBrl(activeCardFeeCents)}
              </strong>
            </p>
          ) : null}
          <div className="mt-2.5 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
            {selectedItems.map((item) => (
              <span
                key={item.number}
                className="tabular-nums rounded-lg border border-[#166534]/25 bg-[#E8F5EC] px-2 py-0.5 text-xs font-semibold text-[#166534]"
              >
                {item.label}
              </span>
            ))}
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
          >
            {errorMessage}
          </div>
        ) : null}

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="checkout-participant-name"
              className="block text-sm font-semibold text-[#122620]"
            >
              Nome completo <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="checkout-participant-name"
              type="text"
              required
              autoComplete="name"
              placeholder="Ex.: Maria Fernanda Costa"
              value={participantName}
              onChange={(event) => setParticipantName(event.target.value)}
              disabled={isSubmitting}
              className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#122620] placeholder:text-[#94A3B8] focus:border-[#166534] focus:outline-none disabled:bg-[#F8FAFC]"
            />
            <p className="mt-1 text-xs text-[#4B5D56]">
              Apenas o seu nome será exibido nos Números da grade pública.
            </p>
          </div>

          <div>
            <label
              htmlFor="checkout-participant-whatsapp"
              className="block text-sm font-semibold text-[#122620]"
            >
              WhatsApp com DDD <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="checkout-participant-whatsapp"
              type="tel"
              required
              autoComplete="tel"
              placeholder="(11) 99999-9999"
              value={participantWhatsapp}
              onChange={(event) => setParticipantWhatsapp(event.target.value)}
              disabled={isSubmitting}
              className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#122620] placeholder:text-[#94A3B8] focus:border-[#166534] focus:outline-none disabled:bg-[#F8FAFC]"
            />
            <p className="mt-1 text-xs text-[#4B5D56]">
              Usado para confirmar seu Pedido e consultar seus Números depois (não fica público).
            </p>
          </div>

          <div>
            <label
              htmlFor="checkout-participant-email"
              className="block text-sm font-semibold text-[#122620]"
            >
              E-mail <span className="text-xs font-normal text-[#4B5D56]">(opcional)</span>
            </label>
            <input
              id="checkout-participant-email"
              type="email"
              autoComplete="email"
              placeholder="voce@exemplo.com"
              value={participantEmail}
              onChange={(event) => setParticipantEmail(event.target.value)}
              disabled={isSubmitting}
              className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#122620] placeholder:text-[#94A3B8] focus:border-[#166534] focus:outline-none disabled:bg-[#F8FAFC]"
            />
          </div>

          <fieldset>
            <legend className="block text-sm font-semibold text-[#122620]">
              Forma de pagamento <span className="text-[#B91C1C]">*</span>
            </legend>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                  paymentMethod === "PIX"
                    ? "border-[#166534] bg-[#E8F5EC]"
                    : "border-[#E2E8E2] bg-white hover:bg-[#F8F9F6]"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="PIX"
                  checked={paymentMethod === "PIX"}
                  onChange={() => setPaymentMethod("PIX")}
                  disabled={isSubmitting}
                  className="mt-1 accent-[#166534]"
                />
                <div>
                  <span className="block text-sm font-semibold text-[#122620]">
                    Pix
                  </span>
                  <span className="block text-xs text-[#4B5D56]">
                    QR Code e Copia e Cola com valor exato ({formatCurrencyBrl(totalCents)})
                  </span>
                </div>
              </label>

              {acceptsCard ? (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    paymentMethod === "CARD"
                      ? "border-[#166534] bg-[#E8F5EC]"
                      : "border-[#E2E8E2] bg-white hover:bg-[#F8F9F6]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="CARD"
                    checked={paymentMethod === "CARD"}
                    onChange={() => setPaymentMethod("CARD")}
                    disabled={isSubmitting}
                    className="mt-1 accent-[#166534]"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-[#122620]">
                      Cartão (crédito/débito)
                    </span>
                    <span className="block text-xs text-[#4B5D56]">
                      {previewCardFeeCents > 0
                        ? `Total ${formatCurrencyBrl(totalCents + previewCardFeeCents)} (inclui taxa de ${formatBasisPointsPercent(cardFeeBasisPoints)}) · até ${cardMaxInstallments}x no Mercado Pago`
                        : `Mesmo valor do Pix (${formatCurrencyBrl(totalCents)}) · até ${cardMaxInstallments}x no Mercado Pago`}
                    </span>
                  </div>
                </label>
              ) : null}

              {acceptsCash ? (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    paymentMethod === "CASH"
                      ? "border-[#166534] bg-[#E8F5EC]"
                      : "border-[#E2E8E2] bg-white hover:bg-[#F8F9F6]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="CASH"
                    checked={paymentMethod === "CASH"}
                    onChange={() => setPaymentMethod("CASH")}
                    disabled={isSubmitting}
                    className="mt-1 accent-[#166534]"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-[#122620]">
                      Dinheiro
                    </span>
                    <span className="block text-xs text-[#4B5D56]">
                      Acerto presencial com o Organizador
                    </span>
                  </div>
                </label>
              ) : null}
            </div>
          </fieldset>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-11 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold text-[#122620] hover:bg-[#F8F9F6] disabled:opacity-50"
            >
              Voltar à grade
            </button>
            <button
              type="submit"
              disabled={isSubmitting || selectedItems.length === 0}
              className="min-h-11 rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D] disabled:opacity-50"
            >
              {isSubmitting ? "Reservando Números..." : "Confirmar Reserva"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
