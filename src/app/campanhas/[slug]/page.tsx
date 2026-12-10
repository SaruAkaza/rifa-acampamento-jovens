import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CampaignGallery } from "@/components/campaign-gallery";
import { CampaignNumberWorkspace } from "@/components/campaign-number-workspace";
import { PublicSellerSignup } from "@/components/public-seller-signup";
import { formatCurrencyBrl } from "@/core";
import { getSeededCore } from "@/lib/core";
import { isVideoEmbedUrl } from "@/lib/media-embed";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const core = await getSeededCore();
  const campaign = await core.getPublicCampaignBySlug(slug);

  const appName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Sorteiaê";

  if (!campaign) {
    return {
      title: `Campanha não encontrada — ${appName}`,
    };
  }

  const title = `${campaign.title} — ${appName}`;
  const summary = campaign.subtitle.trim() || campaign.description.trim();
  const description = `${summary} (${formatCurrencyBrl(campaign.unitPriceCents)} por número)`;
  const fallbackGalleryImage =
    campaign.images.find((image) => !isVideoEmbedUrl(image.url)) ??
    campaign.images[0];
  const ogImageUrl = campaign.coverImageUrl || fallbackGalleryImage?.url || null;
  const ogImageAlt = campaign.coverImageUrl
    ? campaign.title
    : fallbackGalleryImage?.alt || campaign.title;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      locale: "pt_BR",
      images: ogImageUrl
        ? [
            {
              url: ogImageUrl,
              alt: ogImageAlt,
            },
          ]
        : [],
    },
    twitter: {
      card: ogImageUrl ? "summary_large_image" : "summary",
      title,
      description,
      images: ogImageUrl ? [ogImageUrl] : [],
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

      {/* Cabeçalho compacto no mobile: título e valor aparecem antes do vídeo/fotos */}
      <section className="ticket-card mb-5 p-5 lg:hidden">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F231B]">
              {campaign.title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#4C6057]">
              {campaign.subtitle}
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-[#146C43]/20 bg-[#E6F4EC] px-4 py-2">
            <span className="block text-[11px] font-medium text-[#146C43]">
              Valor por número
            </span>
            <span className="font-mono tabular-nums text-lg font-bold text-[#0F5434]">
              {formatCurrencyBrl(campaign.unitPriceCents)}
            </span>
          </div>
        </div>
      </section>

      {/* Galeria + Card de informações e Prêmio em destaque */}
      <section className="mb-8 grid gap-6 lg:grid-cols-12 lg:gap-7">
        <div className="lg:col-span-6">
          <CampaignGallery title={campaign.title} images={campaign.images} />
        </div>

        <div className="ticket-card flex flex-col justify-between overflow-hidden p-5 sm:p-7 lg:col-span-6">
          <div>
            {/* Título + Preço no desktop */}
            <div className="hidden lg:flex lg:items-start lg:justify-between lg:gap-4">
              <div className="min-w-0">
                <h1 className="text-3xl font-bold tracking-tight text-[#0F231B]">
                  {campaign.title}
                </h1>
                <p className="mt-2 text-base leading-relaxed text-[#4C6057]">
                  {campaign.subtitle}
                </p>
              </div>
              <div className="shrink-0 rounded-xl border border-[#146C43]/20 bg-[#E6F4EC] px-4 py-2.5 text-right">
                <span className="block text-xs font-medium text-[#146C43]">
                  Valor por número
                </span>
                <span className="font-mono tabular-nums text-xl font-bold text-[#0F5434]">
                  {formatCurrencyBrl(campaign.unitPriceCents)}
                </span>
              </div>
            </div>

            <div
              className="ticket-perforation -mx-7 my-6 hidden lg:block"
              aria-hidden="true"
            />

            {/* Destaque principal do Prêmio (1º lugar) */}
            <div className="rounded-2xl border border-[#D97706]/35 bg-[#FFFBEB]/85 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#0F231B]">
                  Prêmio do sorteio
                </h2>
                <span className="inline-flex items-center rounded-full border border-[#D97706]/35 bg-white px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                  1º lugar
                </span>
              </div>
              <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-[#4C3812]">
                {campaign.prizeDescription}
              </p>
            </div>

            {/* Causa e Regra do sorteio separados com respiro */}
            <div className="mt-5 space-y-4 text-sm leading-relaxed text-[#4C6057]">
              <div className="border-t border-[#DCE3DC] pt-4">
                <h2 className="font-semibold text-[#0F231B]">Sobre a causa</h2>
                <p className="mt-1.5 whitespace-pre-line">{campaign.description}</p>
              </div>
              <div className="border-t border-[#DCE3DC] pt-4">
                <h2 className="font-semibold text-[#0F231B]">Regra do sorteio</h2>
                <p className="mt-1.5 whitespace-pre-line">{campaign.drawRule}</p>
              </div>
              {campaign.combos.length > 0 ? (
                <div className="border-t border-[#DCE3DC] pt-4">
                  <h2 className="font-semibold text-[#0F231B]">Combos promocionais</h2>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {campaign.combos.map((combo) => (
                      <span
                        key={combo.id}
                        className="inline-flex items-center rounded-xl border border-[#146C43]/25 bg-[#E6F4EC] px-3 py-1.5 text-xs font-semibold text-[#0F5434]"
                      >
                        {combo.quantity} números por {formatCurrencyBrl(combo.totalPriceCents)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
              {campaign.showSellerRanking && campaign.sellerRanking.length > 0 ? (
                <div className="border-t border-[#DCE3DC] pt-4">
                  <h2 className="font-semibold text-[#0F231B]">Ranking de vendedores</h2>
                  <ol className="mt-2 space-y-1.5">
                    {campaign.sellerRanking.map((seller, idx) => (
                      <li
                        key={seller.code}
                        className="flex items-center justify-between rounded-lg bg-[#F8F9F6] px-3 py-1.5 text-xs"
                      >
                        <span className="font-medium text-[#0F231B]">
                          {idx + 1}. {seller.name}
                        </span>
                        <span className="font-semibold text-[#146C43]">
                          {seller.paidNumbersCount}{" "}
                          {seller.paidNumbersCount === 1 ? "número" : "números"}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
              {campaign.status === "ACTIVE" && campaign.allowSellerSelfRegistration ? (
                <PublicSellerSignup campaignSlug={campaign.slug} />
              ) : null}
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
        combos={campaign.combos}
      />
    </main>
  );
}
