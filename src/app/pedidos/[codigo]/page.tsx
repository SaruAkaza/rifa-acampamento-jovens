import { notFound } from "next/navigation";
import { OrderDetailView } from "@/components/order-detail-view";
import { getSeededCore } from "@/lib/core";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage(props: {
  params: Promise<{ codigo: string }>;
}) {
  const { codigo } = await props.params;
  const core = await getSeededCore();
  const order = await core.getPublicOrderByCode(codigo);

  if (!order) {
    notFound();
  }

  return (
    <OrderDetailView
      initialOrder={order}
      simulatorEnabled={core.isPaymentSimulatorEnabled()}
    />
  );
}
