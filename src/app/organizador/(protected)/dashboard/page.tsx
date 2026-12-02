import { OrganizerDashboardView } from "@/components/organizer-dashboard-view";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function OrganizerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ campaignId?: string }>;
}) {
  const organizer = await requireAuthenticatedOrganizerPage();
  const resolvedSearchParams = await searchParams;
  const requestedCampaignId = resolvedSearchParams.campaignId?.trim() || undefined;

  const core = await getSeededCore();
  let result = await core.getOrganizerDashboard(organizer.id, {
    campaignId: requestedCampaignId,
  });

  if (!result.ok && requestedCampaignId) {
    result = await core.getOrganizerDashboard(organizer.id);
  }

  if (!result.ok) {
    throw new Error(result.error.message);
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <OrganizerDashboardView initialDashboard={result.data} />
    </main>
  );
}
