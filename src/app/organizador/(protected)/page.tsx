import Link from "next/link";
import { CampaignProgress } from "@/components/campaign-progress";
import { formatCurrencyBrl, type CampaignStatus } from "@/core/client";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<CampaignStatus, { label: string; className: string }> = {
  DRAFT: {
    label: "Rascunho",
    className: "bg-[#F1F5F9] text-[#475569] border-[#E2E8E2]",
  },
  ACTIVE: {
    label: "Ativa",
    className: "bg-[#E8F5EC] text-[#166534] border-[#BBF7D0]",
  },
  CLOSED: {
    label: "Encerrada",
    className: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
  },
};

export default async function OrganizerDashboardPage() {
  const organizer = await requireAuthenticatedOrganizerPage();
  const core = await getSeededCore();
  const result = await core.listOrganizerCampaigns(organizer.id);
  const campaigns = result.ok ? result.data : [];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
            Campanhas da Igreja
          </h1>
          <p className="mt-1 text-sm text-[#4B5D56]">
            Gerencie textos, fotos, quantidade de Números, Modo de Pix e status de cada
            Campanha.
          </p>
        </div>
        <Link
          href="/organizador/campanhas/nova"
          className="inline-flex items-center justify-center rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D]"
        >
          + Nova Campanha
        </Link>
      </div>

      {campaigns.length === 0 ? (
        <section className="rounded-2xl border border-[#E2E8E2] bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-[#122620]">
            Nenhuma Campanha cadastrada ainda
          </h2>
          <p className="mt-2 text-sm text-[#4B5D56]">
            Crie a primeira Campanha para começar a arrecadação.
          </p>
        </section>
      ) : (
        <section aria-label="Todas as Campanhas" className="grid gap-6 md:grid-cols-2">
          {campaigns.map((campaign) => {
            const statusMeta = STATUS_BADGE[campaign.status];
            const pixLabel =
              campaign.pixMode === "AUTOMATIC" ? "Pix Automático" : "Pix Estático";

            return (
              <article
                key={campaign.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8E2] bg-white shadow-xs"
              >
                {campaign.coverImage ? (
                  <div className="aspect-[16/9] w-full overflow-hidden border-b border-[#E2E8E2] bg-[#F2F6F1]">
                    <img
                      src={campaign.coverImage.url}
                      alt={campaign.coverImage.alt}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}

                <div className="flex flex-1 flex-col p-6">
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-[#E2E8E2] bg-[#F8F9F6] px-2.5 py-0.5 text-xs font-medium text-[#122620]">
                      {pixLabel}
                    </span>
                    {campaign.acceptsCard ? (
                      <span className="inline-flex items-center rounded-full border border-[#0284C7]/30 bg-[#F0F9FF] px-2.5 py-0.5 text-xs font-medium text-[#0369A1]">
                        Aceita Cartão (até {campaign.cardMaxInstallments}x)
                      </span>
                    ) : null}
                    {campaign.acceptsCash ? (
                      <span className="inline-flex items-center rounded-full border border-[#E2E8E2] bg-[#F8F9F6] px-2.5 py-0.5 text-xs font-medium text-[#4B5D56]">
                        Aceita Dinheiro
                      </span>
                    ) : null}
                    {campaign.winner ? (
                      <span className="inline-flex items-center rounded-full border border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                        Ganhador: #{campaign.winner.label}
                        {campaign.winner.participantName
                          ? ` — ${campaign.winner.participantName}`
                          : ""}
                      </span>
                    ) : null}
                  </div>

                  <div className="mb-5 flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-[#122620]">
                        {campaign.title}
                      </h2>
                      <p className="mt-1 text-sm text-[#4B5D56]">{campaign.subtitle}</p>
                      <p className="mt-1.5 text-xs text-[#4B5D56]">
                        Slug:{" "}
                        <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[#122620]">
                          /{campaign.slug}
                        </code>{" "}
                        • Limite: {campaign.maxNumbersPerOrder} Números/Pedido • Reserva:{" "}
                        {campaign.reservationExpirationMinutes} min
                      </p>
                    </div>
                    <div className="shrink-0 rounded-xl bg-[#E8F5EC] px-3 py-1.5 text-right">
                      <span className="block text-xs font-medium text-[#166534]">
                        Por Número
                      </span>
                      <span className="tabular-nums text-base font-bold text-[#166534]">
                        {formatCurrencyBrl(campaign.unitPriceCents)}
                      </span>
                    </div>
                  </div>

                  <CampaignProgress
                    counters={campaign.counters}
                    progressLabel="Números da Campanha"
                    compact
                  />

                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link
                      href={`/organizador/campanhas/${campaign.id}/pedidos`}
                      className="inline-flex flex-1 items-center justify-center rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D]"
                    >
                      Gerenciar Pedidos
                    </Link>
                    <Link
                      href={`/organizador/campanhas/${campaign.id}/editar`}
                      className="inline-flex items-center justify-center rounded-xl border border-[#E2E8E2] bg-white px-4 py-2.5 text-sm font-semibold text-[#122620] transition-colors hover:bg-[#F8F9F6]"
                    >
                      Editar Campanha
                    </Link>
                    {campaign.status !== "DRAFT" ? (
                      <Link
                        href={`/campanhas/${campaign.slug}`}
                        className="inline-flex items-center justify-center rounded-xl border border-[#E2E8E2] bg-white px-4 py-2.5 text-sm font-semibold text-[#122620] transition-colors hover:bg-[#F8F9F6]"
                      >
                        Ver vitrine
                      </Link>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
