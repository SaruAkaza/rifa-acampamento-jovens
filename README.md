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

## Deploy gratuito na Vercel + Neon PostgreSQL

1. Suba o repositório para o **GitHub** (pode ser repositório privado).
2. Crie um projeto gratuito na **Vercel** importando o repositório.
3. Na aba **Storage** do projeto na Vercel, adicione um banco **Neon Postgres** (plano gratuito — cria `DATABASE_URL` automaticamente).
4. Em **Settings → Environment Variables**, configure:
   - `SESSION_SECRET`: uma frase longa e aleatória.
   - `APP_URL`: a URL pública do seu projeto na Vercel (ex.: `https://sua-rifa.vercel.app`).
   - *(Opcional)* `RESEND_API_KEY` e `EMAIL_FROM` se quiser envio de e-mail em produção.
5. Faça o **Deploy** (a Vercel usa `build:vercel` automaticamente para trocar o Prisma para PostgreSQL e criar as tabelas) e acesse `/organizador` com `organizador@igreja.local` / `acampamento2026` para trocar a senha e editar a **Campanha** real.

> **Nota sobre imagens na Vercel:** como o ambiente serverless não persiste arquivos em disco, use o campo **"Adicionar URL"** com links públicos de imagens (PNG/JPG).

## Deploy no Umbrel / Docker (PostgreSQL próprio + HTTPS)

Ideal quando o servidor já possui domínio HTTPS (ex.: Cloudflare Tunnel apontando para uma porta local):

1. Clone o repositório no servidor e crie o arquivo `.env` a partir do modelo Docker:

```bash
cp .env.docker.example .env
```

2. Edite o `.env` definindo `POSTGRES_PASSWORD`, `SESSION_SECRET`, `APP_URL` (ex.: `https://acampamento.cronosai.eu`) e `APP_PORT` (ex.: `3080` para não conflitar com a porta 3000).
3. Suba o banco PostgreSQL e a aplicação (cria as tabelas automaticamente):

```bash
docker compose up -d --build
```

4. Aponte o túnel/proxy HTTPS para `http://localhost:<APP_PORT>` (ex.: `http://localhost:3080`).
5. Acesse `/organizador` com `organizador@igreja.local` / `acampamento2026`, troque a senha em **Equipe → Alterar minha senha** e configure a chave Pix real.

> **Backup rápido do banco no Umbrel:**
>
> ```bash
> docker compose exec -T db pg_dump -U postgres acao_entre_amigos > backup.sql
> ```
>
> *(Se estiver migrando dados da Vercel/Neon para o Umbrel, exporte do Neon com `pg_dump` e restaure no container `db` antes de divulgar o novo link.)*


