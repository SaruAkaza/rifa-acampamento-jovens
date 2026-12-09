import Link from "next/link";
import { CampaignProgress } from "@/components/campaign-progress";
import { formatCurrencyBrl, type PublicCampaignSummary } from "@/core";
import { getSeededCore } from "@/lib/core";
import { isVideoEmbedUrl } from "@/lib/media-embed";

export const dynamic = "force-dynamic";

function PublicCampaignCard({ campaign }: { campaign: PublicCampaignSummary }) {
  return (
    <article className="ticket-card flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      {campaign.coverImage && !isVideoEmbedUrl(campaign.coverImage.url) ? (
        <div className="aspect-[16/10] w-full overflow-hidden border-b border-[#DCE3DC] bg-[#EEF2ED]">
          <img
            src={campaign.coverImage.url}
            alt={campaign.coverImage.alt}
            className="h-full w-full object-cover"
          />
        </div>
      ) : null}

      <div className="flex flex-1 flex-col p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-2xl font-bold leading-tight text-[#0F231B]">
              {campaign.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4C6057]">
              {campaign.subtitle}
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-[#146C43]/20 bg-[#E6F4EC] px-3.5 py-2 text-right">
            <span className="block text-[11px] font-medium text-[#146C43]">
              Por número
            </span>
            <span className="font-mono tabular-nums text-lg font-bold text-[#0F5434]">
              {formatCurrencyBrl(campaign.unitPriceCents)}
            </span>
          </div>
        </div>

        <div className="ticket-perforation -mx-6 my-6" aria-hidden="true" />

        <CampaignProgress
          counters={campaign.counters}
          progressLabel="Preenchimento dos números"
          compact
        />

        <div className="mt-6 pt-1">
          <Link
            href={`/campanhas/${campaign.slug}`}
            className="inline-flex w-full items-center justify-center rounded-xl bg-[#146C43] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#146C43]"
          >
            Escolher números
          </Link>
        </div>
      </div>
    </article>
  );
}

export default async function HomePage() {
  const core = await getSeededCore();
  const [organizations, activeCampaigns] = await Promise.all([
    core.listPublicOrganizationsWithCampaigns(),
    core.listActiveCampaigns(),
  ]);

  const ungroupedCampaigns = activeCampaigns.filter((c) => !c.organization);
  const hasAnyCampaign = organizations.length > 0 || ungroupedCampaigns.length > 0;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <section className="mb-10 flex flex-wrap items-end justify-between gap-6 border-b border-[#DCE3DC] pb-8">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-[#0F231B] sm:text-5xl sm:leading-[1.08]">
            Campanhas abertas
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#4C6057]">
            Escolha uma causa ou instituição para ver as ações em andamento, as regras do
            sorteio e os números disponíveis.
          </p>
        </div>

        <Link
          href="/meus-numeros"
          className="inline-flex items-center justify-center rounded-xl border border-[#DCE3DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F231B] shadow-xs transition-colors hover:border-[#146C43]/40 hover:text-[#146C43]"
        >
          Consultar meus números
        </Link>
      </section>

      {!hasAnyCampaign ? (
        <section className="ticket-card p-10 text-center">
          <h2 className="text-xl font-bold text-[#0F231B]">
            Nenhuma campanha ativa no momento
          </h2>
          <p className="mt-2 text-sm text-[#4C6057]">
            Novas ações entre amigos serão publicadas aqui assim que forem liberadas.
          </p>
        </section>
      ) : (
        <div className="space-y-12">
          {organizations.map((org) => (
            <section key={org.id} aria-label={`Campanhas de ${org.name}`}>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#DCE3DC]/80 pb-3">
                <div className="flex items-center gap-3">
                  {org.logoUrl ? (
                    <img
                      src={org.logoUrl}
                      alt={`Logo ${org.name}`}
                      className="h-11 w-11 shrink-0 rounded-xl border border-[#DCE3DC] bg-white object-cover"
                    />
                  ) : null}
                  <div>
                    <h2 className="text-xl font-bold text-[#0F231B] sm:text-2xl">
                      {org.name}
                    </h2>
                    {org.description ? (
                      <p className="mt-1 text-sm text-[#4C6057]">{org.description}</p>
                    ) : null}
                  </div>
                </div>
                <Link
                  href={`/org/${org.slug}`}
                  className="text-sm font-semibold hover:underline"
                  style={{ color: org.primaryColor || "#146C43" }}
                >
                  Ver página da organização →
                </Link>
              </div>

              <div className="grid gap-7 md:grid-cols-2">
                {org.campaigns.map((campaign) => (
                  <PublicCampaignCard key={campaign.id} campaign={campaign} />
                ))}
              </div>
            </section>
          ))}

          {ungroupedCampaigns.length > 0 ? (
            <section aria-label="Outras campanhas ativas">
              <div className="mb-5 border-b border-[#DCE3DC]/80 pb-3">
                <h2 className="text-xl font-bold text-[#0F231B] sm:text-2xl">
                  Outras campanhas
                </h2>
              </div>
              <div className="grid gap-7 md:grid-cols-2">
                {ungroupedCampaigns.map((campaign) => (
                  <PublicCampaignCard key={campaign.id} campaign={campaign} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </main>
  );
}
