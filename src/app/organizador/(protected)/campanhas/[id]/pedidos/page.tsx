import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrganizerCampaignOrdersPanel } from "@/components/organizer-campaign-orders-panel";
import { getSeededCore } from "@/lib/core";
import { resolveReceiptBaseUrlFromHeaders } from "@/lib/receipt-url";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function OrganizerCampaignOrdersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const organizer = await requireAuthenticatedOrganizerPage();
  const { id } = await params;
  const headerStore = await headers();
  const receiptBaseUrl = resolveReceiptBaseUrlFromHeaders(headerStore);

  const core = await getSeededCore();
  const result = await core.getOrganizerCampaignOrdersPanel(organizer.id, id, {
    receiptBaseUrl,
  });

  if (!result.ok) {
    notFound();
  }

  const { campaign } = result.data;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/organizador"
            className="inline-flex items-center text-sm font-medium text-[#166534] hover:underline"
          >
            ← Voltar para Campanhas
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
            Pedidos — {campaign.title}
            {!campaign.canEdit ? (
              <span className="ml-2.5 align-middle rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-medium text-[#475569]">
                Somente leitura
              </span>
            ) : null}
          </h1>
          <p className="mt-1 text-sm text-[#4B5D56]">
            Acompanhe a arrecadação em tempo real, confirme pagamentos manuais e envie
            confirmações no WhatsApp em 1 clique.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/organizador/campanhas/${campaign.id}/exportar-csv`}
            download
            className="inline-flex items-center justify-center rounded-xl border border-[#166534]/30 bg-[#E8F5EC] px-4 py-2 text-sm font-semibold text-[#166534] hover:bg-[#D5EDD9]"
          >
            Exportar CSV (Pagos)
          </a>
          {campaign.canEdit ? (
            <Link
              href={`/organizador/campanhas/${campaign.id}/editar`}
              className="inline-flex items-center justify-center rounded-xl border border-[#E2E8E2] bg-white px-4 py-2 text-sm font-semibold text-[#122620] hover:bg-[#F8F9F6]"
            >
              Editar Campanha
            </Link>
          ) : null}
          {campaign.status !== "DRAFT" ? (
            <Link
              href={`/campanhas/${campaign.slug}`}
              className="inline-flex items-center justify-center rounded-xl border border-[#E2E8E2] bg-white px-4 py-2 text-sm font-semibold text-[#122620] hover:bg-[#F8F9F6]"
            >
              Ver vitrine
            </Link>
          ) : null}
        </div>
      </div>

      <OrganizerCampaignOrdersPanel initialPanel={result.data} />
    </main>
  );
}
