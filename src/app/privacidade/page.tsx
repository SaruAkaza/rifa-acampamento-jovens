import Link from "next/link";

export default function PrivacyPage() {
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
            Política de Privacidade (LGPD)
          </h1>
          <p className="mt-2 text-sm text-[#4C6057]">
            Como tratamos seus dados pessoais em conformidade com a Lei Geral de Proteção
            de Dados (Lei nº 13.709/2018).
          </p>
        </header>

        <section className="space-y-2 text-sm leading-relaxed text-[#4C6057]">
          <h2 className="text-base font-bold text-[#0F231B]">1. Dados Coletados</h2>
          <p>
            Para participação nas campanhas do {appName}, coletamos apenas os dados
            estritamente necessários para identificar sua reserva e emitir seu
            comprovante: nome completo, número de WhatsApp e, opcionalmente, e-mail.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#4C6057]">
          <h2 className="text-base font-bold text-[#0F231B]">
            2. Finalidade e Compartilhamento
          </h2>
          <p>
            Seus dados são utilizados exclusivamente pela organização responsável pela
            campanha para conferência de pagamento, envio do comprovante e contato em
            caso de premiação. Não vendemos nem compartilhamos seus dados com terceiros
            para fins publicitários.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#4C6057]">
          <h2 className="text-base font-bold text-[#0F231B]">
            3. Privacidade na Grade Pública
          </h2>
          <p>
            Seu WhatsApp e e-mail nunca são exibidos publicamente na grade de números ou
            nas APIs abertas de consulta. A consulta em &ldquo;Meus Números&rdquo;
            exige o número de WhatsApp informado no momento da reserva.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#4C6057]">
          <h2 className="text-base font-bold text-[#0F231B]">
            4. Direitos do Titular
          </h2>
          <p>
            Você pode solicitar a atualização ou exclusão dos seus dados pessoais
            diretamente junto aos organizadores da respectiva campanha após o
            encerramento da ação.
          </p>
        </section>
      </article>
    </main>
  );
}
