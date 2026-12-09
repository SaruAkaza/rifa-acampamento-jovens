import { notFound } from "next/navigation";
import { CampaignEditorForm } from "@/components/campaign-editor-form";
import { CampaignMembersManager } from "@/components/campaign-members-manager";
import { CampaignSellersManager } from "@/components/campaign-sellers-manager";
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

  const campaign = result.data;
  if (!campaign.canEdit) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="rounded-2xl border border-[#DCE3DC] bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-[#122620]">
            Acesso somente leitura
          </h1>
          <p className="mt-2 text-sm text-[#4B5D56]">
            Você pode visualizar esta campanha, mas não tem permissão para editá-la. Peça ao
            Master da organização para liberar seu acesso de edição.
          </p>
        </div>
      </main>
    );
  }

  const canDelegateCampaign =
    organizer.isSuperAdmin ||
    (campaign.organizationId !== null &&
      organizer.organizations.some(
        (m) => m.organizationId === campaign.organizationId && m.role === "ORG_MASTER",
      ));

  const [orgsResult, membersResult, organizersResult, sellersResult] = await Promise.all([
    core.listOrganizations(organizer.id),
    canDelegateCampaign
      ? core.listCampaignMembers(organizer.id, campaign.id)
      : Promise.resolve({ ok: true as const, data: [] }),
    canDelegateCampaign
      ? core.listOrganizers(organizer.id)
      : Promise.resolve({ ok: true as const, data: [] }),
    core.listCampaignSellers(organizer.id, campaign.id),
  ]);

  const allOrganizations = orgsResult.ok ? orgsResult.data : [];
  const managedOrganizations = organizer.isSuperAdmin
    ? allOrganizations
    : allOrganizations.filter((org) =>
        organizer.organizations.some(
          (m) => m.organizationId === org.id && m.role === "ORG_MASTER",
        ),
      );

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-[#122620] sm:text-3xl">
          Editar Campanha: {campaign.title}
        </h1>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Atualize textos, imagens, quantidade de Números, Modo de Pix e status da
          Campanha.
        </p>
      </div>

      <CampaignEditorForm
        mode="edit"
        initialCampaign={campaign}
        availableOrganizations={
          managedOrganizations.length > 0
            ? managedOrganizations.map((org) => ({
                id: org.id,
                slug: org.slug,
                name: org.name,
                description: org.description,
                logoUrl: org.logoUrl,
                primaryColor: org.primaryColor,
              }))
            : campaign.organization
              ? [campaign.organization]
              : []
        }
      />

      {canDelegateCampaign ? (
        <CampaignMembersManager
          campaignId={campaign.id}
          initialMembers={membersResult.ok ? membersResult.data : []}
          availableOrganizers={organizersResult.ok ? organizersResult.data : []}
        />
      ) : null}

      <CampaignSellersManager
        campaignId={campaign.id}
        campaignSlug={campaign.slug}
        initialSellers={sellersResult.ok ? sellersResult.data : []}
      />
    </main>
  );
}
