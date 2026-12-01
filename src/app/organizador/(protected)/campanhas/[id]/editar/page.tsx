import { notFound } from "next/navigation";
import { CampaignEditorForm } from "@/components/campaign-editor-form";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function EditCampaignPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const organizer = await requireAuthenticatedOrganizerPage();
  const { id } = await params;

  const core = await getSeededCore();
  const result = await core.getOrganizerCampaignById(organizer.id, id);

  if (!result.ok) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
          Editar Campanha: {result.data.title}
        </h1>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Atualize textos, imagens, quantidade de Números, Modo de Pix e status da
          Campanha.
        </p>
      </div>

      <CampaignEditorForm mode="edit" initialCampaign={result.data} />
    </main>
  );
}
