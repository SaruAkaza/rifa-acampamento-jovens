# Sorteiaê: plataforma de campanhas e ações entre amigos

[![CI](https://github.com/SaruAkaza/rifa-acampamento-jovens/actions/workflows/ci.yml/badge.svg)](https://github.com/SaruAkaza/rifa-acampamento-jovens/actions/workflows/ci.yml) [![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-2f7d5b)](LICENSE)

Aplicação web multi-campanhas para organizar ações entre amigos e arrecadações comunitárias. O sistema controla reserva atômica de números, geração de cobranças Pix e cartão, conferência de pedidos e apuração auditável de sorteios.

![Página de uma campanha de demonstração no Sorteiaê](docs/media/campanha.png)

## Recursos principais

### Vitrine pública e reserva de números
- Exibição das campanhas ativas com barra de progresso, galeria de fotos e busca rápida na grade de números.
- Escolha manual de números na grade ou seleção aleatória pela função Escolha rápida.
- Reserva atômica por transação no banco de dados, evitando que duas pessoas reservem o mesmo número ao mesmo tempo.
- Liberação automática de reservas vencidas após o prazo configurado na campanha.

### Pagamentos via Pix, Cartão e Dinheiro
- Pix Estático com geração de código EMV (BR Code com CRC16), QR Code e baixa manual pelo organizador.
- Pix Automático via Mercado Pago com confirmação instantânea por webhook validado por assinatura.
- Pagamento com cartão via Mercado Pago Checkout Pro, com configuração de parcelamento máximo e repasse opcional de taxa por campanha.
- Registro de pagamentos presenciais em dinheiro com aprovação manual no painel.

### Consulta de comprovante e WhatsApp
- Consulta de pedidos e números em `/meus-numeros` utilizando o WhatsApp informado na reserva.
- Página individual do comprovante com código público do pedido, QR Code Pix (quando pendente) e opção de envio por e-mail via Resend.
- Disparo de confirmação no WhatsApp em um clique pelo painel do organizador, já com resumo dos números e link do comprovante.
- Envio automático opcional pela Evolution API assim que o pagamento é confirmado, quando as variáveis de ambiente estiverem configuradas.

### Painel do organizador e dashboard gerencial
- Gestão de campanhas em rascunho, ativas ou encerradas, com upload local de imagens ou cadastro por URL.
- Lista de pedidos por campanha com busca, filtros por status e meio de pagamento, confirmação manual, cancelamento de reserva e exclusão permanente com confirmação dupla.
- Dashboard gerencial (`/organizador/dashboard`) com receita bruta e líquida, taxas de cartão, acompanhamento de meta, série diária, divisão por meio de pagamento e ranking de participantes.
- Controle de equipe para cadastrar novos organizadores e alterar a própria senha.

### Sorteio e exportação CSV
- Exportação em CSV com codificação UTF-8 BOM dos números pagos, pronta para abertura no Excel.
- Sorteio aleatório auditável entre os números pagos ou registro manual do número sorteado (com aviso quando um número não pago é informado).

## Tecnologias utilizadas

- Backend e frontend: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4.
- Banco de dados: Prisma ORM (SQLite em desenvolvimento e testes; PostgreSQL em produção).
- Integrações e utilitários: `qrcode` para geração de QR Code Pix, API do Mercado Pago (Pix e Checkout Pro), Resend para e-mails transacionais.
- Testes: Vitest para regras de negócio, expiração, webhooks, pagamentos e painel gerencial.

## Como executar

### Pré-requisitos
- Node.js 22 ou superior.

### 1. Instalação das dependências
```bash
npm install
```

### 2. Configuração das variáveis de ambiente
Copie o arquivo de exemplo para `.env` e preencha os valores do seu ambiente:
```bash
cp .env.example .env
```

Principais variáveis disponíveis:

| Variável | Uso |
| :--- | :--- |
| `DATABASE_URL` | String de conexão do banco (`file:./dev.db` no SQLite local ou URL do PostgreSQL) |
| `SESSION_SECRET` | Chave longa e aleatória usada para assinar o cookie de sessão do organizador |
| `APP_URL` | URL pública do site usada nos links de comprovante, webhooks e metadados |
| `NEXT_PUBLIC_APP_NAME` | Nome exibido na barra do site e nos metadados (padrão: `Sorteiaê`) |
| `INITIAL_ORGANIZER_NAME` | Nome do organizador criado na inicialização (opcional em desenvolvimento) |
| `INITIAL_ORGANIZER_EMAIL` | E-mail do organizador inicial criado no primeiro boot |
| `INITIAL_ORGANIZER_PASSWORD` | Senha do organizador inicial criado no primeiro boot |
| `RESEND_API_KEY` | Chave opcional do Resend para enviar comprovantes por e-mail em produção |
| `EMAIL_FROM` | Remetente verificado no Resend |
| `EVOLUTION_API_URL` | URL base opcional da Evolution API para envio automático no WhatsApp |
| `EVOLUTION_API_KEY` | Chave de API da instância na Evolution API |
| `EVOLUTION_INSTANCE` | Nome da instância conectada na Evolution API |
| `MERCADO_PAGO_FALLBACK_PAYER_EMAIL` | E-mail padrão enviado ao Mercado Pago quando o participante não informa e-mail |

Para testes locais sem definir `INITIAL_ORGANIZER_EMAIL` e `INITIAL_ORGANIZER_PASSWORD`, o seed usa as credenciais de desenvolvimento configuradas em `src/core/seed.ts` (`organizador@igreja.local` / `acampamento2026`). Em produção, defina suas próprias credenciais antes de subir a aplicação e altere a senha em `/organizador/equipe`.

### 3. Inicialização do banco e do servidor
```bash
npm run db:push
npm run db:seed
npm run dev
```

Para validar tipos, suíte de testes e build de produção:
```bash
npm run check
```

### 4. Acesso local
- Vitrine pública: `http://localhost:3000`
- Meus Números: `http://localhost:3000/meus-numeros`
- Painel do Organizador: `http://localhost:3000/organizador`

### Deploy com Docker (PostgreSQL)
1. Copie `.env.docker.example` para `.env` e preencha `POSTGRES_PASSWORD`, `SESSION_SECRET`, `APP_URL`, `INITIAL_ORGANIZER_EMAIL` e `INITIAL_ORGANIZER_PASSWORD`.
2. Suba os containers de banco e aplicação:
```bash
docker compose up -d --build
```
3. Aponte o proxy reverso ou túnel HTTPS para `http://localhost:<APP_PORT>` (padrão `3080`).

### Deploy na Vercel + Neon PostgreSQL
1. Importe o repositório na Vercel e adicione um banco PostgreSQL (por exemplo, Neon).
2. Configure nas variáveis de ambiente `DATABASE_URL`, `SESSION_SECRET`, `APP_URL`, `INITIAL_ORGANIZER_EMAIL` e `INITIAL_ORGANIZER_PASSWORD` (e opcionalmente `RESEND_API_KEY` / `EMAIL_FROM`).
3. O script `build:vercel` ajusta o schema Prisma para PostgreSQL, executa `prisma db push` e gera o build automaticamente. Nesse ambiente, cadastre imagens da campanha por URL pública em vez de upload em disco.

## Estrutura do projeto

```text
rifa-acampamento-jovens/
├── prisma/
│   ├── schema.prisma                # Modelos Organizer, Campaign, Order e NumberAllocation
│   └── seed.ts                      # Script CLI de inicialização do banco
├── public/
│   └── images/                      # Ilustrações padrão da campanha inicial
├── scripts/
│   └── prepare-prisma-schema.mjs    # Ajuste automático do provider Prisma (SQLite/PostgreSQL)
├── src/
│   ├── app/                         # Páginas públicas, painel /organizador e rotas de API
│   ├── components/                  # Componentes React de vitrine, checkout, dashboard e editor
│   ├── core/                        # Regras de negócio, validação, Pix, sorteio, CSV e testes Vitest
│   └── lib/                         # Sessão assinada por HMAC, helpers HTTP e instância do Core
├── Dockerfile                       # Build multi-stage para produção com Docker
├── docker-compose.yml               # Orquestração da aplicação com PostgreSQL 16
└── README.md
```

## Perfis de acesso

- Participante: acessa a vitrine pública, escolhe números, realiza o pagamento e consulta pedidos em `/meus-numeros` sem necessidade de login.
- Organizador: autentica em `/organizador/login` para criar e editar campanhas, gerenciar pedidos, visualizar o dashboard financeiro, exportar relatórios, registrar sorteios e administrar a equipe.

## Autor

Desenvolvido por **Matheus Izaias** ([GitHub @SaruAkaza](https://github.com/SaruAkaza)).

## Licença

Distribuído sob licença MIT. Consulte o arquivo `LICENSE`.
