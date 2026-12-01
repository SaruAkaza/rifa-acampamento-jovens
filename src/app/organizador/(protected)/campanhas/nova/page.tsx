import { CampaignEditorForm } from "@/components/campaign-editor-form";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function NewCampaignPage() {
  await requireAuthenticatedOrganizerPage();

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
          Nova Campanha
        </h1>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Configure uma nova Campanha da igreja para arrecadação de fundos.
        </p>
      </div>

      <CampaignEditorForm mode="create" />
    </main>
  );
}
