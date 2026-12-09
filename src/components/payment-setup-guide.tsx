"use client";

import { useState } from "react";

interface PaymentSetupGuideProps {
  campaignSlug: string;
}

export function PaymentSetupGuide({ campaignSlug }: PaymentSetupGuideProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const normalizedSlug = campaignSlug.trim() || "slug-da-campanha";
  const webhookPath = `/api/webhooks/pix/${normalizedSlug}`;

  function handleCopyWebhook() {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://seu-dominio.com";
    const fullUrl = `${origin}${webhookPath}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(fullUrl).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    }
  }

  return (
    <div className="rounded-xl border border-[#146C43]/30 bg-[#E6F4EC]/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#0F231B]">
            Guia passo a passo: como configurar PIX e Token do Mercado Pago
          </h3>
          <p className="text-xs text-[#4C6057]">
            Veja onde gerar seu Access Token, configurar o Webhook e cadastrar sua chave PIX.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="rounded-lg border border-[#146C43]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#146C43] transition-colors hover:bg-[#E6F4EC]"
        >
          {open ? "Ocultar guia" : "Abrir passo a passo"}
        </button>
      </div>

      {open ? (
        <div className="mt-4 space-y-4 border-t border-[#146C43]/20 pt-4 text-xs text-[#0F231B]">
          <div className="rounded-lg border border-[#DCE3DC] bg-white p-3.5 space-y-2">
            <h4 className="font-bold text-[#146C43]">
              Opção A — PIX Estático (Taxa Zero, confirmação manual)
            </h4>
            <ol className="list-decimal space-y-1 pl-4 text-[#4C6057]">
              <li>
                Escolha qualquer chave PIX ativa da conta da causa ou tesouraria (CPF/CNPJ,
                e-mail, telefone ou chave aleatória).
              </li>
              <li>
                Preencha <strong>Chave Pix</strong>, <strong>Nome do recebedor</strong> (até 25
                caracteres, sem acentos especiais) e <strong>Cidade</strong> (ex.:{" "}
                <code>SAO PAULO</code>).
              </li>
              <li>
                Quando um participante pagar, o valor cai direto na conta e você dá baixa
                manualmente em <strong>Gerenciar Pedidos</strong>.
              </li>
            </ol>
          </div>

          <div className="rounded-lg border border-[#DCE3DC] bg-white p-3.5 space-y-2.5">
            <h4 className="font-bold text-[#146C43]">
              Opção B — PIX Automático e/ou Cartão (Mercado Pago)
            </h4>
            <ol className="list-decimal space-y-1.5 pl-4 text-[#4C6057]">
              <li>
                Acesse o{" "}
                <a
                  href="https://www.mercadopago.com.br/developers/panel/app"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#146C43] underline hover:text-[#0F5434]"
                >
                  Painel de Desenvolvedores do Mercado Pago
                </a>{" "}
                usando a conta que vai receber os pagamentos da campanha.
              </li>
              <li>
                Clique em <strong>Criar aplicação</strong>, informe um nome (ex.:{" "}
                <em>Sorteiaê - {normalizedSlug}</em>), selecione{" "}
                <strong>Pagamentos online</strong> e confirme.
              </li>
              <li>
                No menu lateral da aplicação, abra{" "}
                <strong>Credenciais de produção</strong>, ative as credenciais e copie o{" "}
                <strong>Access Token</strong> (começa com <code>APP_USR-...</code>). Cole no
                campo <em>Access Token do Mercado Pago</em> abaixo.
              </li>
              <li>
                No menu lateral, vá em <strong>Webhooks → Configurar notificações</strong> (
                <a
                  href="https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#146C43] underline hover:text-[#0F5434]"
                >
                  ver documentação oficial
                </a>
                ), cole a URL abaixo no campo <strong>URL de produção</strong> e marque o evento{" "}
                <strong>Pagamentos (payment)</strong>:
                <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg border border-[#DCE3DC] bg-[#F8F9F6] p-2">
                  <code className="flex-1 break-all font-mono text-[11px] text-[#0F231B]">
                    {webhookPath}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyWebhook}
                    className="shrink-0 rounded-md bg-[#146C43] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0F5434]"
                  >
                    {copied ? "Copiado!" : "Copiar URL completa"}
                  </button>
                </div>
              </li>
              <li>
                (Opcional, recomendado) Copie a <strong>Assinatura secreta</strong> gerada pelo
                Mercado Pago na tela de Webhook e cole no campo{" "}
                <em>Segredo do Webhook</em> abaixo para validar a autenticidade das notificações.
              </li>
            </ol>
          </div>
        </div>
      ) : null}
    </div>
  );
}
