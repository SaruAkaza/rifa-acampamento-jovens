import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CampaignGallery } from "@/components/campaign-gallery";
import { CampaignNumberWorkspace } from "@/components/campaign-number-workspace";
import { formatCurrencyBrl } from "@/core";
import { getSeededCore } from "@/lib/core";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const core = await getSeededCore();
  const campaign = await core.getPublicCampaignBySlug(slug);

  if (!campaign) {
    return {
      title: "Campanha não encontrada — Ação entre Amigos",
    };
  }

  const title = `${campaign.title} — Ação entre Amigos`;
  const summary = campaign.subtitle.trim() || campaign.description.trim();
  const description = `${summary} (${formatCurrencyBrl(campaign.unitPriceCents)} por número)`;
  const firstImage = campaign.images[0];

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      locale: "pt_BR",
      images: firstImage
        ? [
            {
              url: firstImage.url,
              alt: firstImage.alt || campaign.title,
            },
          ]
        : [],
    },
    twitter: {
      card: firstImage ? "summary_large_image" : "summary",
      title,
      description,
      images: firstImage ? [firstImage.url] : [],
    },
  };
}

export default async function CampaignDetailPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const core = await getSeededCore();
  const campaign = await core.getPublicCampaignBySlug(slug);

  if (!campaign) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#4C6057] transition-colors hover:bg-white hover:text-[#0F231B]"
        >
          ← Voltar às campanhas
        </Link>
        <Link
          href={`/meus-numeros?campanha=${encodeURIComponent(campaign.slug)}`}
          className="inline-flex items-center rounded-xl border border-[#DCE3DC] bg-white px-4 py-2 text-sm font-semibold text-[#0F231B] shadow-xs transition-colors hover:border-[#146C43]/40 hover:text-[#146C43]"
        >
          Meus Números
        </Link>
      </div>

      {/* Cabeçalho da Campanha */}
      <section className="mb-8 grid gap-7 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <CampaignGallery title={campaign.title} images={campaign.images} />
        </div>

        <div className="ticket-card flex flex-col justify-between overflow-hidden p-6 sm:p-7 lg:col-span-6">
          <div>
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-[#0F231B] sm:text-3xl">
                  {campaign.title}
                </h1>
                <p className="mt-2 text-base leading-relaxed text-[#4C6057]">
                  {campaign.subtitle}
                </p>
              </div>
              <div className="shrink-0 rounded-xl border border-[#146C43]/20 bg-[#E6F4EC] px-4 py-2.5 sm:text-right">
                <span className="block text-xs font-medium text-[#146C43]">
                  Valor por número
                </span>
                <span className="font-mono tabular-nums text-xl font-bold text-[#0F5434]">
                  {formatCurrencyBrl(campaign.unitPriceCents)}
                </span>
              </div>
            </div>

            <div className="ticket-perforation -mx-6 my-6 sm:-mx-7" aria-hidden="true" />

            <div className="space-y-4 text-sm leading-relaxed text-[#4C6057]">
              <div>
                <h2 className="font-semibold text-[#0F231B]">Sobre a causa</h2>
                <p className="mt-1">{campaign.description}</p>
              </div>
              <div>
                <h2 className="font-semibold text-[#0F231B]">Prêmio</h2>
                <p className="mt-1">{campaign.prizeDescription}</p>
              </div>
              <div>
                <h2 className="font-semibold text-[#0F231B]">Regra do sorteio</h2>
                <p className="mt-1">{campaign.drawRule}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Contadores em tempo real, Escolha rápida e Grade */}
      <CampaignNumberWorkspace
        campaignSlug={campaign.slug}
        initialStatus={campaign.status}
        totalNumbers={campaign.totalNumbers}
        unitPriceCents={campaign.unitPriceCents}
        maxNumbersPerOrder={campaign.maxNumbersPerOrder}
        reservationExpirationMinutes={campaign.reservationExpirationMinutes}
        initialAcceptsCash={campaign.acceptsCash}
        initialAcceptsCard={campaign.acceptsCard}
        initialCardFeeBasisPoints={campaign.cardFeeBasisPoints}
        initialCardMaxInstallments={campaign.cardMaxInstallments}
        initialCounters={campaign.counters}
        initialNumbers={campaign.numbers}
        initialWinner={campaign.winner}
      />
    </main>
  );
}
