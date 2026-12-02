import { redirect } from "next/navigation";
import { OrganizerLoginForm } from "@/components/organizer-login-form";
import { getAuthenticatedOrganizer } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function OrganizerLoginPage() {
  const organizer = await getAuthenticatedOrganizer();
  if (organizer) {
    redirect("/organizador");
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <section className="ticket-card overflow-hidden p-6 sm:p-8">
        <div>
          <span className="inline-block rounded-full border border-[#146C43]/20 bg-[#E6F4EC] px-3 py-1 text-xs font-semibold text-[#0F5434]">
            Área administrativa
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#0F231B]">
            Entrar como Organizador
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#4C6057]">
            Gerencie campanhas, fotos, meios de pagamento, pedidos e equipe.
          </p>
        </div>

        <div className="ticket-perforation -mx-6 my-6 sm:-mx-8" aria-hidden="true" />

        <OrganizerLoginForm />
      </section>
    </main>
  );
}
