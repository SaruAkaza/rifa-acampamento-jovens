import { NextResponse } from "next/server";
import { getSeededCore } from "@/lib/core";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const core = await getSeededCore();
  const campaign = await core.getPublicCampaignBySlug(slug);

  if (!campaign) {
    return NextResponse.json(
      { error: { code: "CAMPAIGN_NOT_FOUND", message: "Campanha não encontrada." } },
      { status: 404 },
    );
  }

  return NextResponse.json({
    status: campaign.status,
    acceptsCash: campaign.acceptsCash,
    acceptsCard: campaign.acceptsCard,
    cardFeeBasisPoints: campaign.cardFeeBasisPoints,
    cardMaxInstallments: campaign.cardMaxInstallments,
    counters: campaign.counters,
    numbers: campaign.numbers,
    winner: campaign.winner,
  });
}
