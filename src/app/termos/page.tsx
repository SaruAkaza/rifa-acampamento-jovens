import Link from "next/link";

export default function TermsPage() {
  const appName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Sorteiaê";

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6">
        <Link
          href="/"
          className="text-sm font-semibold text-[#146C43] hover:text-[#0F5434] hover:underline"
        >
          ← Voltar às campanhas
        </Link>
      </div>

      <article className="ticket-card space-y-6 p-6 sm:p-10">
        <header className="border-b border-[#DCE3DC] pb-5">
          <h1 className="text-3xl font-bold tracking-tight text-[#0F231B]">
            Termos de Uso
          </h1>
          <p className="mt-2 text-sm text-[#4C6057]">
            Condições gerais de utilização da plataforma {appName}.
          </p>
        </header>

        <section className="space-y-2 text-sm leading-relaxed text-[#4C6057]">
          <h2 className="text-base font-bold text-[#0F231B]">1. Objeto da Plataforma</h2>
          <p>
            O {appName} é uma ferramenta tecnológica de gestão para campanhas de
            arrecadação de fundos e ações entre amigos promovidas por igrejas,
            ministérios, projetos sociais e organizações cadastradas.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#4C6057]">
          <h2 className="text-base font-bold text-[#0F231B]">
            2. Responsabilidade das Organizações
          </h2>
          <p>
            Cada organização e seus respectivos administradores são integralmente
            responsáveis pelas informações publicadas em suas campanhas, pela
            regularidade da ação, pela entrega dos prêmios anunciados e pelo
            recebimento dos valores via PIX ou gateway configurado.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#4C6057]">
          <h2 className="text-base font-bold text-[#0F231B]">
            3. Reservas e Confirmação de Pagamento
          </h2>
          <p>
            Os números selecionados permanecem reservados pelo prazo definido em cada
            campanha. Caso o pagamento não seja confirmado dentro do prazo de expiração,
            os números retornam automaticamente para disponibilidade pública.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#4C6057]">
          <h2 className="text-base font-bold text-[#0F231B]">
            4. Planos e Limites de Uso
          </h2>
          <p>
            O acesso de novas organizações é gerenciado pela administração da
            plataforma, podendo estar sujeito a planos e limites de campanhas ativas
            simultâneas conforme acordado com cada instituição.
          </p>
        </section>
      </article>
    </main>
  );
}
