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
      <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6">
          <span className="inline-block rounded-full bg-[#E8F5EC] px-3 py-1 text-xs font-semibold text-[#166534]">
            Área da Igreja
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#122620]">
            Entrar como Organizador
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#4B5D56]">
            Acesse o painel para gerenciar Campanhas, imagens, Modo de Pix e a equipe de
            Organizadores.
          </p>
        </div>

        <OrganizerLoginForm />
      </section>
    </main>
  );
}
