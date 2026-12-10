"use client";

import Link from "next/link";
import { formatCurrencyBrl, type CampaignSellerItem } from "@/core/client";

interface CampaignSellersPodiumProps {
  campaignId: string;
  canEdit: boolean;
  sellers: CampaignSellerItem[];
}

const PODIUM_STYLES = [
  {
    rank: 1,
    medal: "🥇",
    badge: "1º Lugar",
    cardClass:
      "border-[#F59E0B]/50 bg-gradient-to-b from-[#FFFBEB] to-white shadow-sm md:-mt-3 md:pb-6",
    badgeClass: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  },
  {
    rank: 2,
    medal: "🥈",
    badge: "2º Lugar",
    cardClass: "border-[#CBD5E1] bg-gradient-to-b from-[#F8FAFC] to-white",
    badgeClass: "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]",
  },
  {
    rank: 3,
    medal: "🥉",
    badge: "3º Lugar",
    cardClass: "border-[#D97706]/35 bg-gradient-to-b from-[#FFF7ED] to-white",
    badgeClass: "bg-[#FFEDD5] text-[#9A3412] border-[#FED7AA]",
  },
] as const;

export function CampaignSellersPodium({
  campaignId,
  canEdit,
  sellers,
}: CampaignSellersPodiumProps) {
  if (sellers.length === 0) {
    return null;
  }

  const topThree = sellers.slice(0, 3);
  const others = sellers.slice(3);

  // Ordem visual no desktop: 2º (esquerda), 1º (centro elevado), 3º (direita)
  const podiumOrder =
    topThree.length >= 3
      ? [
          { seller: topThree[1], style: PODIUM_STYLES[1] },
          { seller: topThree[0], style: PODIUM_STYLES[0] },
          { seller: topThree[2], style: PODIUM_STYLES[2] },
        ]
      : topThree.map((seller, idx) => ({
          seller,
          style: PODIUM_STYLES[idx],
        }));

  return (
    <section className="rounded-2xl border border-[#DCE3DC] bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E2] pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F231B]">
            Pódio de Vendedores
          </h2>
          <p className="text-xs text-[#4C6057]">
            Ranking baseado exclusivamente em números de pedidos já pagos.
          </p>
        </div>
        {canEdit ? (
          <Link
            href={`/organizador/campanhas/${campaignId}/editar`}
            className="rounded-lg border border-[#DCE3DC] bg-[#F8F9F6] px-3 py-1.5 text-xs font-semibold text-[#0F231B] hover:bg-[#EEF2ED]"
          >
            Gerenciar vendedores
          </Link>
        ) : null}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3 md:items-end">
        {podiumOrder.map(({ seller, style }) => (
          <article
            key={seller.id}
            className={`rounded-2xl border p-4 text-center transition-shadow ${style.cardClass}`}
          >
            <div className="text-2xl leading-none" aria-hidden="true">
              {style.medal}
            </div>
            <span
              className={`mt-2 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${style.badgeClass}`}
            >
              {style.badge}
            </span>
            <h3 className="mt-2.5 truncate text-base font-bold text-[#0F231B]">
              {seller.name}
            </h3>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#146C43]">
              {seller.paidNumbersCount}
              <span className="ml-1 text-xs font-medium text-[#4C6057]">
                {seller.paidNumbersCount === 1 ? "número" : "números"}
              </span>
            </p>
            <p className="mt-1 text-xs text-[#4C6057]">
              {seller.paidOrdersCount}{" "}
              {seller.paidOrdersCount === 1 ? "pedido" : "pedidos"} •{" "}
              <strong className="text-[#0F231B]">
                {formatCurrencyBrl(seller.paidRevenueCents)}
              </strong>
            </p>
          </article>
        ))}
      </div>

      {others.length > 0 ? (
        <div className="mt-5 border-t border-[#E2E8E2] pt-4">
          <p className="mb-2 text-xs font-semibold text-[#4C6057]">
            Demais vendedores ({others.length})
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((seller, idx) => (
              <div
                key={seller.id}
                className="flex items-center justify-between rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] px-3 py-2 text-xs"
              >
                <span className="truncate font-medium text-[#0F231B]">
                  <strong className="mr-1 text-[#146C43]">#{idx + 4}</strong>
                  {seller.name}
                </span>
                <span className="shrink-0 font-mono font-semibold text-[#146C43]">
                  {seller.paidNumbersCount} ({formatCurrencyBrl(seller.paidRevenueCents)})
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
