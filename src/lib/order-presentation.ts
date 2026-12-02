import type { OrderStatus, PaymentMethod } from "@/core/client";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  PIX: "Pix",
  CARD: "Cartão",
  CASH: "Dinheiro",
};

export const ORDER_STATUS_BADGE: Record<
  OrderStatus,
  { label: string; className: string }
> = {
  RESERVED: {
    label: "Reserva ativa",
    className: "border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]",
  },
  PAID: {
    label: "Pago",
    className: "border-[#166534]/30 bg-[#E8F5EC] text-[#166534]",
  },
  EXPIRED: {
    label: "Reserva expirada",
    className: "border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]",
  },
  CANCELLED: {
    label: "Cancelado",
    className: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
  },
};

export function formatDateTimePtBr(isoString: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(isoString));
}
