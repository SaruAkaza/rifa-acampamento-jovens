import Link from "next/link";
import { formatCurrencyBrl } from "@/core";
import { getSeededCore } from "@/lib/core";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const core = await getSeededCore();
  const campaigns = await core.listActiveCampaigns();

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <section className="mb-10 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-[#122620] sm:text-4xl">
          Campanhas da Igreja
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[#4B5D56]">
          Escolha uma Campanha ativa para conferir a causa, as regras do sorteio
          e os Números disponíveis para participação.
        </p>
      </section>

      {campaigns.length === 0 ? (
        <section className="rounded-2xl border border-[#E2E8E2] bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-[#122620]">
            Nenhuma Campanha ativa no momento
          </h2>
          <p className="mt-2 text-sm text-[#4B5D56]">
            Em breve novas ações comunitárias serão publicadas aqui.
          </p>
        </section>
      ) : (
        <section
          aria-label="Lista de Campanhas ativas"
          className="grid gap-6 md:grid-cols-2"
        >
          {campaigns.map((campaign) => {
            const occupiedCount =
              campaign.counters.reserved + campaign.counters.paid;
            const progressPercent =
              campaign.counters.total > 0
                ? Math.round((occupiedCount / campaign.counters.total) * 100)
                : 0;

            return (
              <article
                key={campaign.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8E2] bg-white shadow-xs"
              >
                {campaign.coverImage ? (
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-[#E2E8E2] bg-[#F2F6F1]">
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
                      <h2 className="text-xl font-bold text-[#122620]">
                        {campaign.title}
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#4B5D56]">
                        {campaign.subtitle}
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

                  <div className="mt-6">
                    <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#4B5D56]">
                      <span>Progresso da Campanha</span>
                      <span className="tabular-nums">
                        {occupiedCount} de {campaign.counters.total} ({progressPercent}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className="h-full rounded-full bg-[#166534] transition-all"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <dl className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-3 text-center">
                    <div>
                      <dt className="text-xs text-[#4B5D56]">Disponíveis</dt>
                      <dd className="tabular-nums mt-0.5 text-base font-bold text-[#166534]">
                        {campaign.counters.available}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#4B5D56]">Reservados</dt>
                      <dd className="tabular-nums mt-0.5 text-base font-bold text-[#B45309]">
                        {campaign.counters.reserved}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#4B5D56]">Pagos</dt>
                      <dd className="tabular-nums mt-0.5 text-base font-bold text-[#475569]">
                        {campaign.counters.paid}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-6 pt-1">
                    <Link
                      href={`/campanhas/${campaign.slug}`}
                      className="inline-flex w-full items-center justify-center rounded-xl bg-[#166534] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#14532D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#166534]"
                    >
                      Ver números da campanha
                    </Link>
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
