# Ação entre Amigos — Campanhas da Igreja

Aplicação web multi-campanhas para gerenciar arrecadações da igreja, iniciando pela Campanha **Acampamento de Jovens**.

## Como rodar localmente

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

Acesse:
- **Vitrine pública:** `http://localhost:3000`
- **Meus Números (consulta por WhatsApp):** `http://localhost:3000/meus-numeros`
- **Painel do Organizador:** `http://localhost:3000/organizador`

> **Acesso inicial criado pelo seed:**
> - **E-mail:** `organizador@igreja.local`
> - **Senha:** `acampamento2026`
>
> Altere a senha imediatamente após o primeiro login em **Painel do Organizador → Equipe → Alterar minha senha**.

## Verificação completa

Rode tipos, suíte Vitest e build de produção em um único comando:

```bash
npm run check
```

## Variáveis de ambiente

Copie `.env.example` para `.env` e ajuste para seu ambiente:

| Variável | Uso |
| :--- | :--- |
| `DATABASE_URL` | String de conexão do banco (`file:./dev.db` no SQLite local ou URL do PostgreSQL/MySQL) |
| `SESSION_SECRET` | Segredo forte para assinar cookies de sessão do **Organizador** |
| `APP_URL` | URL pública do site (usada nos links de **Comprovante**, webhooks e prévias Open Graph) |
| `RESEND_API_KEY` | Chave opcional do Resend (plano gratuito) para enviar e-mail de **Comprovante** em produção |
| `EMAIL_FROM` | Remetente verificado no Resend (ex.: `Campanhas da Igreja <no-reply@suaigreja.org>`) |
| `MERCADO_PAGO_FALLBACK_PAYER_EMAIL` | E-mail padrão usado quando o **Participante** não informa e-mail no `Pix Automático` |

## Limpando dados de teste antes do lançamento

Para zerar pedidos e cadastros de teste no SQLite local mantendo uma base limpa:

```bash
rm prisma/dev.db
npm run db:push
npm run db:seed
```

*(No Windows PowerShell: `Remove-Item prisma\dev.db` seguido de `npm run db:push` e `npm run db:seed`.)*

## Migrando para PostgreSQL ou MySQL

O schema em `prisma/schema.prisma` usa apenas tipos escalares universais e valores monetários em centavos inteiros:

1. Altere `provider = "sqlite"` em `prisma/schema.prisma` para `"postgresql"` (ou `"mysql"`).
2. Atualize `DATABASE_URL` no `.env` com a string de conexão do seu banco.
3. Rode `npm run db:generate && npm run db:push && npm run db:seed`.
