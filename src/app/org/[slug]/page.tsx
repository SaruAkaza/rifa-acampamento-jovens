import Link from "next/link";
import { notFound } from "next/navigation";
import { CampaignProgress } from "@/components/campaign-progress";
import { formatCurrencyBrl } from "@/core";
import { getSeededCore } from "@/lib/core";
import { isVideoEmbedUrl } from "@/lib/media-embed";

export const dynamic = "force-dynamic";

export default async function PublicOrganizationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const core = await getSeededCore();
  const organization = await core.getPublicOrganizationBySlug(slug);

  if (!organization) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6">
        <Link
          href="/"
          className="text-sm font-semibold text-[#146C43] hover:text-[#0F5434] hover:underline"
        >
          ← Ver todas as organizações
        </Link>
      </div>

      <section className="mb-10 flex flex-wrap items-end justify-between gap-6 border-b border-[#DCE3DC] pb-8">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full border border-[#146C43]/25 bg-[#E6F4EC] px-3 py-1 text-xs font-semibold text-[#0F5434]">
            Organização
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#0F231B] sm:text-5xl sm:leading-[1.08]">
            {organization.name}
          </h1>
          {organization.description ? (
            <p className="mt-3 text-base leading-relaxed text-[#4C6057]">
              {organization.description}
            </p>
          ) : null}
        </div>

        <Link
          href="/meus-numeros"
          className="inline-flex items-center justify-center rounded-xl border border-[#DCE3DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F231B] shadow-xs transition-colors hover:border-[#146C43]/40 hover:text-[#146C43]"
        >
          Consultar meus números
        </Link>
      </section>

      {organization.campaigns.length === 0 ? (
        <section className="ticket-card p-10 text-center">
          <h2 className="text-xl font-bold text-[#0F231B]">
            Nenhuma campanha ativa no momento
          </h2>
          <p className="mt-2 text-sm text-[#4C6057]">
            Novas campanhas de {organization.name} serão publicadas aqui em breve.
          </p>
        </section>
      ) : (
        <section
          aria-label={`Campanhas ativas de ${organization.name}`}
          className="grid gap-7 md:grid-cols-2"
        >
          {organization.campaigns.map((campaign) => (
            <article
              key={campaign.id}
              className="ticket-card flex flex-col overflow-hidden transition-shadow hover:shadow-md"
            >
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
                    <h2 className="text-2xl font-bold leading-tight text-[#0F231B]">
                      {campaign.title}
                    </h2>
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
          ))}
        </section>
      )}
    </main>
  );
}
