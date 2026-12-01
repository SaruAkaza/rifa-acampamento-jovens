# 03: Consulta "Meus Números", Comprovante, Simulador Local e Pix Automático

**What to build:** Entregar a jornada pós-reserva completa do **Participante**: consulta de todos os seus **Pedidos** na área **Meus Números** informando o WhatsApp, atualização automática da página do **Pedido** para exibir o **Comprovante** de sucesso assim que o status mudar para `Pago`, botão para copiar ou compartilhar o **Comprovante** no próprio WhatsApp, disparo opcional de e-mail de confirmação (com Preview/Log Local gratuito em desenvolvimento e provedor gratuito plugável em produção), suporte ao modo `Pix Automático` via gateway (Mercado Pago com baixa por webhook idempotente) e botão do **Simulador Local** (visível exclusivamente fora de produção) para aprovar pagamentos em 1 clique durante testes locais.

**Blocked by:** 02: Criação de Pedido, Reserva Atômica, Pix Estático e Expiração Automática

**Status:** ready-for-agent

- [ ] Na área **Meus Números**, o **Participante** informa seu WhatsApp e visualiza todos os seus **Pedidos** com status atualizado, podendo reabrir o QR Code/Copia e Cola de uma **Reserva** ativa ou acessar o **Comprovante** de **Pedidos** pagos.
- [ ] Quando um **Pedido** passa para `Pago`, sua página atualiza automaticamente para exibir o **Comprovante** contendo nome do **Participante**, **Campanha**, **Números** garantidos, valor pago, data/hora de confirmação e botão para copiar/compartilhar no próprio WhatsApp.
- [ ] Em ambiente de desenvolvimento/teste, a tela do **Pedido** pendente exibe um botão claro do **Simulador Local** que aprova o pagamento instantaneamente sem movimentar dinheiro real; em ambiente de produção esse recurso fica bloqueado e invisível.
- [ ] Quando uma **Campanha** estiver configurada com `Pix Automático`, a criação do **Pedido** gera cobrança dinâmica pelo adaptador do gateway e a notificação webhook confirma o **Pedido** de forma idempotente, mudando seus **Números** para `Pago`.
- [ ] Ao confirmar pagamento de um **Pedido** que possua e-mail preenchido, o adaptador de e-mail envia o **Comprovante** (registrando preview local em desenvolvimento), sem jamais reverter o pagamento caso o envio de e-mail falhe.
- [ ] Testes automatizados cobrem a consulta **Meus Números**, idempotência de confirmação, geração do **Comprovante**, disparo resiliente de e-mail e bloqueio do simulador em modo produção.
