import { OrganizerTeamManager } from "@/components/organizer-team-manager";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function OrganizerTeamPage() {
  const organizer = await requireAuthenticatedOrganizerPage();
  const core = await getSeededCore();
  const [result, orgsResult] = await Promise.all([
    core.listOrganizers(organizer.id),
    core.listOrganizations(organizer.id),
  ]);
  const organizers = result.ok ? result.data : [];
  const allOrganizations = orgsResult.ok ? orgsResult.data : [];
  const managedOrganizations = organizer.isSuperAdmin
    ? allOrganizations
    : allOrganizations.filter((org) =>
        organizer.organizations.some(
          (m) => m.organizationId === org.id && m.role === "ORG_MASTER",
        ),
      );

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
          Equipe de Organizadores
        </h1>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Gerencie as contas autorizadas e seus papéis nas organizações.
        </p>
      </div>

      <OrganizerTeamManager
        initialOrganizers={organizers}
        currentOrganizerId={organizer.id}
        currentOrganizer={organizer}
        managedOrganizations={managedOrganizations}
      />
    </main>
  );
}
