import { CampaignEditorForm } from "@/components/campaign-editor-form";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function NewCampaignPage() {
  const organizer = await requireAuthenticatedOrganizerPage();
  const core = await getSeededCore();
  const orgsResult = await core.listOrganizations(organizer.id);
  const allOrganizations = orgsResult.ok ? orgsResult.data : [];
  const managedOrganizations = organizer.isSuperAdmin
    ? allOrganizations
    : allOrganizations.filter((org) =>
        organizer.organizations.some(
          (m) => m.organizationId === org.id && m.role === "ORG_MASTER",
        ),
      );

  if (managedOrganizations.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="rounded-2xl border border-[#DCE3DC] bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-[#122620]">Permissão necessária</h1>
          <p className="mt-2 text-sm text-[#4B5D56]">
            Apenas o Super-Admin ou um Master de Organização podem criar novas Campanhas.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
          Nova Campanha
        </h1>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Configure uma nova Campanha vinculada à sua organização.
        </p>
      </div>

      <CampaignEditorForm
        mode="create"
        availableOrganizations={managedOrganizations.map((org) => ({
          id: org.id,
          slug: org.slug,
          name: org.name,
          description: org.description,
          logoUrl: org.logoUrl,
          primaryColor: org.primaryColor,
        }))}
      />
    </main>
  );
}
