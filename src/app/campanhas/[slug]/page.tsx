import Link from "next/link";
import { notFound } from "next/navigation";
import { CampaignGallery } from "@/components/campaign-gallery";
import { CampaignNumberWorkspace } from "@/components/campaign-number-workspace";
import { formatCurrencyBrl } from "@/core";
import { getSeededCore } from "@/lib/core";

export const dynamic = "force-dynamic";

export default async function CampaignDetailPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const core = await getSeededCore();
  const campaign = await core.getPublicCampaignBySlug(slug);

  if (!campaign) {
    notFound();
  }

  const occupiedCount = campaign.counters.reserved + campaign.counters.paid;
  const progressPercent =
    campaign.counters.total > 0
      ? Math.round((occupiedCount / campaign.counters.total) * 100)
      : 0;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center rounded-lg px-2 py-1 text-sm font-medium text-[#4B5D56] hover:bg-white hover:text-[#122620]"
        >
          Voltar às campanhas
        </Link>
      </div>

      {/* Cabeçalho da Campanha */}
      <section className="mb-8 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <CampaignGallery title={campaign.title} images={campaign.images} />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs lg:col-span-6">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
                  {campaign.title}
                </h1>
                <p className="mt-2 text-base text-[#4B5D56]">
                  {campaign.subtitle}
                </p>
              </div>
              <div className="rounded-xl bg-[#E8F5EC] px-4 py-2 text-right">
                <span className="block text-xs font-medium text-[#166534]">
                  Valor por Número
                </span>
                <span className="tabular-nums text-xl font-bold text-[#166534]">
                  {formatCurrencyBrl(campaign.unitPriceCents)}
                </span>
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#4B5D56]">
                <span>Andamento</span>
                <span className="tabular-nums">
                  {occupiedCount} de {campaign.counters.total} Números ({progressPercent}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                  className="h-full rounded-full bg-[#166534]"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-3.5 text-center">
              <div>
                <dt className="text-xs font-medium text-[#4B5D56]">
                  Disponível
                </dt>
                <dd className="tabular-nums mt-1 text-xl font-bold text-[#166534]">
                  {campaign.counters.available}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#4B5D56]">
                  Reservado
                </dt>
                <dd className="tabular-nums mt-1 text-xl font-bold text-[#B45309]">
                  {campaign.counters.reserved}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#4B5D56]">Pago</dt>
                <dd className="tabular-nums mt-1 text-xl font-bold text-[#475569]">
                  {campaign.counters.paid}
                </dd>
              </div>
            </dl>

            <div className="mt-6 space-y-4 text-sm leading-relaxed text-[#4B5D56]">
              <div>
                <h2 className="font-semibold text-[#122620]">Sobre a causa</h2>
                <p className="mt-1">{campaign.description}</p>
              </div>
              <div>
                <h2 className="font-semibold text-[#122620]">Prêmio</h2>
                <p className="mt-1">{campaign.prizeDescription}</p>
              </div>
              <div>
                <h2 className="font-semibold text-[#122620]">
                  Regra do sorteio
                </h2>
                <p className="mt-1">{campaign.drawRule}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Grade e Escolha rápida */}
      <CampaignNumberWorkspace
        campaignSlug={campaign.slug}
        totalNumbers={campaign.totalNumbers}
        unitPriceCents={campaign.unitPriceCents}
        maxNumbersPerOrder={campaign.maxNumbersPerOrder}
        counters={campaign.counters}
        numbers={campaign.numbers}
      />
    </main>
  );
}
