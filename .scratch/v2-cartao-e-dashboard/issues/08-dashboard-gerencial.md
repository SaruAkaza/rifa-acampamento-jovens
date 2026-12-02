# 08: Dashboard Gerencial e Financeiro do Organizador

**What to build:** Adicionar uma aba **Dashboard** no Painel do **Organizador** oferecendo visão consolidada de todas as **Campanhas** e filtro por **Campanha** específica, para que a liderança e a tesouraria da igreja acompanhem com clareza quem comprou, quantos **Números** adquiriu, quanto pagou e como estão as vendas ao longo dos dias — com cartões de KPI (total arrecadado, progresso contra a meta financeira, **Números** vendidos, ticket médio e taxa de conversão), gráfico responsivo de arrecadação diária, quebra por forma de pagamento (`Pix`, `Cartão`, `Dinheiro`), ranking de maiores apoiadores e tabela pesquisável de compradores pagos.

**Blocked by:** 07: Pagamento com Cartão via Mercado Pago Checkout Pro

**Status:** ready-for-agent

- [ ] O Painel do **Organizador** inclui navegação para a página **Dashboard**, protegida pela autenticação de **Organizador**, com seletor para alternar entre visão geral (*Todas as Campanhas*) e qualquer **Campanha** individual.
- [ ] Os indicadores exibem total arrecadado confirmado (separando eventuais taxas de cartão repassadas), valor em **Reservas** ativas, progresso percentual da meta financeira (quando definida), ticket médio dos **Pedidos** pagos e taxa de conversão (`Pagos` vs. `Expirados/Cancelados`).
- [ ] Um gráfico diário responsivo exibe a evolução de arrecadação e quantidade de **Números** confirmados por dia no fuso horário de Brasília.
- [ ] Um painel de meios de pagamento detalha quantidade de **Pedidos**, valor arrecadado e percentual para `Pix`, `Cartão` e `Dinheiro`.
- [ ] O **Dashboard** exibe o ranking dos maiores apoiadores (agrupados por **Participante**) e uma lista pesquisável de quem comprou (nome, WhatsApp, **Campanha**, **Números**, método de pagamento, valor pago e data de confirmação).
- [ ] Testes automatizados validam autorização, reconciliação de **Reservas** expiradas, precisão dos cálculos financeiros/conversão/ranking e filtragem global vs. por **Campanha** através do **Core**.
