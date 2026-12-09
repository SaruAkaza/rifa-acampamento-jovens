import { OrganizerOrganizationsManager } from "@/components/organizer-organizations-manager";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function OrganizerOrganizationsPage() {
  const organizer = await requireAuthenticatedOrganizerPage();
  const core = await getSeededCore();

  const [orgsResult, organizersResult] = await Promise.all([
    core.listOrganizations(organizer.id),
    core.listOrganizers(organizer.id),
  ]);

  const organizations = orgsResult.ok ? orgsResult.data : [];
  const availableOrganizers = organizersResult.ok ? organizersResult.data : [];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
          Organizações (Guarda-chuvas)
        </h1>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Gerencie as igrejas, ministérios e projetos parceiros, bem como seus Masters e
          Visualizadores.
        </p>
      </div>

      <OrganizerOrganizationsManager
        initialOrganizations={organizations}
        availableOrganizers={availableOrganizers}
        currentOrganizer={organizer}
      />
    </main>
  );
}
