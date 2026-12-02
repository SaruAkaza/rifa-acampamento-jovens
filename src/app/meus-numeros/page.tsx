import Link from "next/link";
import { MyOrdersLookup } from "@/components/my-orders-lookup";

export const dynamic = "force-dynamic";

export default async function MeusNumerosPage(props: {
  searchParams: Promise<{ campanha?: string }>;
}) {
  const { campanha } = await props.searchParams;
  const initialCampaignSlug =
    typeof campanha === "string" && campanha.trim() ? campanha.trim() : null;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6">
        <Link
          href={
            initialCampaignSlug
              ? `/campanhas/${encodeURIComponent(initialCampaignSlug)}`
              : "/"
          }
          className="inline-flex items-center rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#4C6057] transition-colors hover:bg-white hover:text-[#0F231B]"
        >
          {initialCampaignSlug ? "← Voltar à campanha" : "← Voltar às campanhas"}
        </Link>
      </div>

      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F231B] sm:text-3xl">
          Meus Números
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#4C6057] sm:text-base">
          Informe o WhatsApp usado na reserva para reabrir o QR Code Pix ou acessar o
          comprovante dos seus números garantidos.
        </p>
      </header>

      <MyOrdersLookup initialCampaignSlug={initialCampaignSlug} />
    </main>
  );
}
