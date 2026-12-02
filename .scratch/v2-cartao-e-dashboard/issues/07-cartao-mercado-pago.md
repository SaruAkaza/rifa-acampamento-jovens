# 07: Pagamento com Cartão via Mercado Pago Checkout Pro

**What to build:** Permitir que cada **Campanha** habilite pagamento com `Cartão` (crédito/débito) via Mercado Pago Checkout Pro diretamente pela conta Mercado Pago da igreja — com configuração opcional de limite de parcelas, percentual de repasse de taxa do cartão (padrão 0%) e meta financeira da **Campanha**. No fechamento do **Pedido**, o **Participante** pode selecionar `Cartão`, visualiza exatamente o valor calculado no servidor (com ou sem taxa opcional), recebe a **Reserva** atômica e um botão seguro para pagar no Checkout Pro do Mercado Pago, retornando automaticamente para a página do **Pedido** que exibe o **Comprovante** assim que o webhook (ou o **Simulador Local** em desenvolvimento) confirmar o pagamento.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] A configuração da **Campanha** no Painel do **Organizador** permite habilitar `Cartão`, definir máximo de parcelas (1x a 12x), informar taxa opcional de repasse (padrão 0%) e meta financeira opcional, exigindo `Access Token` do Mercado Pago quando `Cartão` estiver ativo em **Campanha** publicada.
- [ ] O cálculo de valor total e taxa opcional de cartão acontece em centavos inteiros no servidor (sem confiar em valores enviados pelo navegador), armazenando o acréscimo separadamente no **Pedido**.
- [ ] Quando `Cartão` está habilitado, o formulário de fechamento exibe a opção `Cartão` junto com o resumo transparente do valor final (destacando eventual taxa, se houver).
- [ ] Criar um **Pedido** em `Cartão` cria uma preferência oficial no adaptador do Mercado Pago Checkout Pro (com `external_reference` do **Pedido**, URLs de retorno e webhook) e exibe botão direto de pagamento na tela do **Pedido**.
- [ ] A confirmação via webhook do Mercado Pago ou via **Simulador Local** (apenas fora de produção) atualiza o **Pedido** em `Cartão` de forma idempotente para `Pago`, marca os **Números** como `Pago`, exibe o **Comprovante** e dispara e-mail opcional se preenchido.
- [ ] Testes automatizados cobrem configuração da **Campanha**, cálculo da taxa, criação do Checkout Pro via adaptador, confirmação idempotente de **Pedido** em `Cartão` e bloqueio quando `Cartão` está desabilitado.
