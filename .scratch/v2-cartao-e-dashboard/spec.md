# v2: Pagamento com Cartão (Mercado Pago Checkout Pro) e Dashboard Gerencial

Status: ready-for-agent

## Problem Statement

Com o sistema já em produção para a igreja, surgiu a necessidade de ampliar a acessibilidade das contribuições permitindo que **Participantes** paguem também com **Cartão de crédito ou débito** de forma direta na conta Mercado Pago da igreja — sem depender de gateways intermediários de terceiros e garantindo que o valor cobrado seja calculado e validado integralmente no servidor. Além disso, a liderança e a tesouraria precisam de um **Dashboard Gerencial e Financeiro** (com visão consolidada de todas as **Campanhas** e filtro por **Campanha** individual) para enxergar rapidamente quem comprou, quantos **Números** escolheu, quanto pagou, a evolução diária das vendas, o progresso em relação à meta financeira, a distribuição entre `Pix`, `Cartão` e `Dinheiro` e a taxa de conversão das **Reservas**.

## Solution

Uma extensão nativa em duas entregas sobre a arquitetura existente do **Core**:

1. **Pagamento com Cartão via Mercado Pago Checkout Pro:** cada **Campanha** passa a permitir habilitar `Cartão` (independentemente de o **Modo de Pix** estar em `Pix Estático` taxa zero ou `Pix Automático`), configurar limite máximo de parcelas, definir um percentual opcional de repasse de taxa do cartão (padrão 0%, absorvido pela igreja) e informar uma meta financeira opcional. Quando o **Participante** escolhe `Cartão` no fechamento do **Pedido**, o **Core** calcula o valor exato (subtotal + taxa opcional) no servidor, cria uma preferência segura no Mercado Pago Checkout Pro usando o `Access Token` configurado na **Campanha** e exibe o botão direto para o ambiente de pagamento do Mercado Pago (com retorno automático para a página do **Pedido** e confirmação via webhook assinado exibindo o **Comprovante**). Em desenvolvimento, o **Simulador Local** também aprova **Pedidos** em `Cartão`.
2. **Dashboard Gerencial e Financeiro do Organizador:** uma nova seção **Dashboard** no Painel do **Organizador** (responsiva para uso confortável no celular e computador) com seletor de escopo (*Todas as Campanhas* ou uma **Campanha** específica), exibindo indicadores financeiros e operacionais (total arrecadado, progresso contra a meta, ticket médio, total de **Pedidos** pagos, taxa de conversão de **Reservas**), gráfico de arrecadação diária, quebra por método de pagamento (`Pix`, `Cartão`, `Dinheiro`), ranking de maiores apoiadores e tabela pesquisável de compradores.

## User Stories

1. Como um **Organizador**, quero habilitar ou desabilitar pagamento via `Cartão` por **Campanha**, mesmo quando o **Modo de Pix** da **Campanha** for `Pix Estático`, para oferecer cartão sem abrir mão do Pix taxa zero.
2. Como um **Organizador**, quero configurar na **Campanha** o número máximo de parcelas aceitas no `Cartão` (1x a 12x), um percentual opcional de acréscimo/repasse da taxa do cartão (padrão 0%) e uma meta financeira opcional em reais, para adequar cada arrecadação à realidade da igreja.
3. Como um **Organizador**, quero reutilizar as credenciais do Mercado Pago configuradas na **Campanha** (`Access Token` e `Segredo do webhook`) também quando `Cartão` estiver habilitado em conjunto com `Pix Estático`, mantendo-as protegidas fora das páginas públicas.
4. Como um **Participante**, quero visualizar no fechamento do **Pedido** a opção `Cartão` (quando habilitada na **Campanha**), vendo claramente se há algum acréscimo de taxa ou o valor idêntico ao Pix antes de confirmar, para decidir com transparência como pagar.
5. Como um **Participante** que escolheu `Cartão`, quero que meu **Pedido** reserve atomicamente meus **Números** e gere um link oficial seguro do Mercado Pago Checkout Pro calculado com o valor exato no servidor, para pagar no cartão com segurança e sem risco de alteração de valor.
6. Como um **Participante**, quero retornar automaticamente do Checkout Pro do Mercado Pago para a página do meu **Pedido** e ver o status atualizado para `Pago` com meu **Comprovante** assim que o webhook confirmar o pagamento, recebendo também e-mail opcional se preenchido.
7. Como um **Desenvolvedor/Organizador em ambiente local**, quero aprovar **Pedidos** em `Cartão` pelo **Simulador Local** em desenvolvimento (invisível em produção), para testar todo o fluxo sem passar um cartão real.
8. Como um **Organizador**, quero acessar uma aba **Dashboard** no Painel do **Organizador** e alternar entre a visão consolidada de todas as **Campanhas** ou o detalhamento de uma **Campanha** específica, para acompanhar tanto o evento atual quanto o histórico da igreja.
9. Como um **Organizador**, quero ver no **Dashboard** os cartões de KPI com valor total arrecadado (e taxa opcional de cartão separada), barra de progresso da meta financeira, quantidade de **Números** vendidos, ticket médio por **Pedido** pago e taxa de conversão (`Pagos` vs. `Expirados/Cancelados`).
10. Como um **Organizador**, quero ver um gráfico claro da evolução diária de arrecadação e quantidade de **Números** pagos, para identificar em quais dias ou cultos houve maior engajamento.
11. Como um **Organizador**, quero ver a distribuição da arrecadação por método de pagamento (`Pix`, `Cartão` e `Dinheiro`), com total em reais, quantidade de **Pedidos** e percentual de cada meio, para facilitar a conciliação da tesouraria.
12. Como um **Organizador**, quero consultar o ranking dos maiores apoiadores (por valor pago e quantidade de **Números**) e uma lista completa/pesquisável de compradores (nome, WhatsApp, **Campanha**, **Números**, método, valor pago e data), para prestar contas e agradecer os participantes.

## Implementation Decisions

- **Extensão da costura do adaptador de pagamento:**
  - Aproveitar o adaptador de gateway já existente para adicionar suporte à criação de preferência de Checkout Pro (`Cartão`) no Mercado Pago (enviando título da **Campanha**, valor total em reais calculado no servidor, `external_reference` com o código público do **Pedido**, URLs de retorno para a página do **Pedido**, `notification_url` do webhook e restrição de meios excluindo boleto e limitando `installments` conforme configuração da **Campanha**).
  - O **Simulador Local** passa a suportar também cobranças de Checkout Pro em ambiente não produtivo, permitindo aprovação em 1 clique pelo mesmo fluxo já existente.
  - A rota de webhook existente passa a confirmar idempotentemente tanto pagamentos via `Pix Automático` quanto pagamentos via `Cartão` (Checkout Pro) da mesma **Campanha**, validando assinatura quando o segredo estiver configurado e consultando o pagamento oficial na API do Mercado Pago antes de marcar o **Pedido** como `PAID`.
- **Evolução portável do schema Prisma (SQLite + PostgreSQL):**
  - Adicionar em `Campaign`: `acceptsCard` (booleano, padrão falso), `cardFeePercent` (inteiro em pontos-base ou percentual decimal inteiro, ex.: `cardFeeBasisPoints` em centésimos de porcento para manter aritmética exata em inteiros), `cardMaxInstallments` (inteiro, padrão 12) e `goalCents` (inteiro opcional).
  - Adicionar em `Order`: `cardFeeCents` (inteiro, padrão 0) e `checkoutUrl` (texto opcional), além de aceitar `CARD` como método de pagamento válido.
  - Manter todos os novos campos em tipos escalares universais (inteiros, booleanos e strings) para preservar 100% da portabilidade SQLite ↔ PostgreSQL.
- **Agregação do Dashboard na costura do Core:**
  - Expor uma operação única de leitura no **Core** para o **Organizador** autenticado (`getOrganizerDashboard`), aceitando filtro opcional por `campaignId` e período, reconciliando **Reservas** vencidas antes de calcular os indicadores e retornando todos os agregados prontos para exibição (KPIs, série diária agrupada no fuso `America/Sao_Paulo`, quebra por método de pagamento, ranking de apoiadores agrupado por WhatsApp normalizado e lista recente/pesquisável de compradores pagos).
  - Renderizar o gráfico de barras diário diretamente com SVG/Tailwind responsivo sem adicionar bibliotecas pesadas de gráficos.

## Testing Decisions

- **Costura principal única (`Core` + SQLite real + gateway fake/simulador):**
  - Testar criação de **Pedido** em `Cartão` com `acceptsCard` habilitado e bloqueio quando desabilitado;
  - Testar cálculo exato em centavos inteiros da taxa opcional do cartão (`0%` padrão vs. percentual configurado) e persistência de `totalCents` e `cardFeeCents`;
  - Testar confirmação via webhook de Checkout Pro e via Simulador Local mudando os **Números** para `PAID` e gerando **Comprovante**;
  - Testar cálculo de todos os blocos do `getOrganizerDashboard` (visão global vs. filtrada por **Campanha**, progresso de meta, ticket médio, taxa de conversão, série diária, quebra `Pix`/`Cartão`/`Dinheiro`, ranking agregado por **Participante** e isolamento para não autenticado).

## Out of Scope

- Captura direta de número de cartão ou CVV dentro de formulários do nosso próprio servidor (todo dado sensível de cartão permanece exclusivamente no ambiente seguro do Mercado Pago Checkout Pro).
- Pagamento recorrente/assinatura mensal ou boleto bancário.
- Integração com um gateway proprietário externo sem documentação pública fechada (como o `Gateway IFB` fechado).
