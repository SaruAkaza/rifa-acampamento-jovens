import Link from "next/link";
import { CampaignProgress } from "@/components/campaign-progress";
import { formatCurrencyBrl, type CampaignStatus } from "@/core/client";
import { getSeededCore } from "@/lib/core";
import { isVideoEmbedUrl } from "@/lib/media-embed";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<CampaignStatus, { label: string; className: string }> = {
  DRAFT: {
    label: "Rascunho",
    className: "bg-[#EEF2F6] text-[#475569] border-[#DCE3DC]",
  },
  ACTIVE: {
    label: "Ativa",
    className: "bg-[#E6F4EC] text-[#0F5434] border-[#BBF7D0]",
  },
  CLOSED: {
    label: "Encerrada",
    className: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  },
};

export default async function OrganizerDashboardPage() {
  const organizer = await requireAuthenticatedOrganizerPage();
  const core = await getSeededCore();
  const result = await core.listOrganizerCampaigns(organizer.id);
  const campaigns = result.ok ? result.data : [];
  const canCreateCampaign =
    organizer.isSuperAdmin ||
    organizer.organizations.some((m) => m.role === "ORG_MASTER");

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#DCE3DC] pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F231B] sm:text-3xl">
            Gerenciar campanhas
          </h1>
          <p className="mt-1 text-sm text-[#4C6057]">
            Atualize textos, imagens, quantidade de números, pagamentos e status de cada
            campanha.
          </p>
        </div>
        {canCreateCampaign ? (
          <Link
            href="/organizador/campanhas/nova"
            className="inline-flex items-center justify-center rounded-xl bg-[#146C43] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434]"
          >
            + Nova campanha
          </Link>
        ) : null}
      </div>

      {campaigns.length === 0 ? (
        <section className="ticket-card p-10 text-center">
          <h2 className="text-lg font-semibold text-[#0F231B]">
            Nenhuma campanha cadastrada ainda
          </h2>
          <p className="mt-2 text-sm text-[#4C6057]">
            Crie a primeira campanha para começar a arrecadação.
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
                className="ticket-card flex flex-col overflow-hidden"
              >
                {campaign.coverImage && !isVideoEmbedUrl(campaign.coverImage.url) ? (
                  <div className="aspect-[16/9] w-full overflow-hidden border-b border-[#DCE3DC] bg-[#EEF2ED]">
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
                    {campaign.organization ? (
                      <span className="inline-flex items-center rounded-full border border-[#146C43]/25 bg-[#E6F4EC]/70 px-2.5 py-0.5 text-xs font-semibold text-[#0F5434]">
                        {campaign.organization.name}
                      </span>
                    ) : null}
                    {!campaign.canEdit ? (
                      <span className="inline-flex items-center rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-medium text-[#475569]">
                        Somente leitura
                      </span>
                    ) : null}
                    <span className="inline-flex items-center rounded-full border border-[#DCE3DC] bg-[#F4F6F3] px-2.5 py-0.5 text-xs font-medium text-[#0F231B]">
                      {pixLabel}
                    </span>
                    {campaign.acceptsCard ? (
                      <span className="inline-flex items-center rounded-full border border-[#0284C7]/30 bg-[#F0F9FF] px-2.5 py-0.5 text-xs font-medium text-[#0369A1]">
                        Cartão (até {campaign.cardMaxInstallments}x)
                      </span>
                    ) : null}
                    {campaign.acceptsCash ? (
                      <span className="inline-flex items-center rounded-full border border-[#DCE3DC] bg-[#F4F6F3] px-2.5 py-0.5 text-xs font-medium text-[#4C6057]">
                        Dinheiro
                      </span>
                    ) : null}
                    {campaign.winner ? (
                      <span className="inline-flex items-center rounded-full border border-[#D97706]/50 bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                        Ganhador: #{campaign.winner.label}
                        {campaign.winner.participantName
                          ? ` — ${campaign.winner.participantName}`
                          : ""}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-[#0F231B]">
                        {campaign.title}
                      </h2>
                      <p className="mt-1 text-sm text-[#4C6057]">{campaign.subtitle}</p>
                      <p className="mt-1.5 text-xs text-[#4C6057]">
                        Slug:{" "}
                        <code className="rounded bg-[#EEF2ED] px-1.5 py-0.5 text-[#0F231B]">
                          /{campaign.slug}
                        </code>{" "}
                        • Máx. {campaign.maxNumbersPerOrder}/pedido • Reserva de{" "}
                        {campaign.reservationExpirationMinutes} min
                      </p>
                    </div>
                    <div className="shrink-0 rounded-xl border border-[#146C43]/20 bg-[#E6F4EC] px-3 py-1.5 text-right">
                      <span className="block text-[11px] font-medium text-[#146C43]">
                        Por número
                      </span>
                      <span className="font-mono tabular-nums text-base font-bold text-[#0F5434]">
                        {formatCurrencyBrl(campaign.unitPriceCents)}
                      </span>
                    </div>
                  </div>

                  <div className="ticket-perforation -mx-6 my-5" aria-hidden="true" />

                  <CampaignProgress
                    counters={campaign.counters}
                    progressLabel="Números da campanha"
                    compact
                  />

                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link
                      href={`/organizador/campanhas/${campaign.id}/pedidos`}
                      className="inline-flex flex-1 items-center justify-center rounded-xl bg-[#146C43] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434]"
                    >
                      {campaign.canEdit ? "Gerenciar Pedidos" : "Ver Pedidos"}
                    </Link>
                    {campaign.canEdit ? (
                      <Link
                        href={`/organizador/campanhas/${campaign.id}/editar`}
                        className="inline-flex items-center justify-center rounded-xl border border-[#DCE3DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F231B] transition-colors hover:bg-[#F4F6F3]"
                      >
                        Editar Campanha
                      </Link>
                    ) : null}
                    {campaign.status !== "DRAFT" ? (
                      <Link
                        href={`/campanhas/${campaign.slug}`}
                        className="inline-flex items-center justify-center rounded-xl border border-[#DCE3DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F231B] transition-colors hover:bg-[#F4F6F3]"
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
