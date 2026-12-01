# 05: Painel de Pedidos, Confirmação Manual e WhatsApp em 1 Clique

**What to build:** Entregar no painel do **Organizador** a visão consolidada e a operação diária de **Pedidos** por **Campanha**: indicadores em tempo real (arrecadação confirmada, valor em **Reservas**, contagem de **Números** por estado e confirmações de WhatsApp pendentes), busca e filtros rápidos de **Pedidos**, confirmação manual de pagamentos (`Pix Estático` ou `Dinheiro`) ou cancelamento de **Reservas** (incluindo tratamento seguro caso um pagamento chegue após expiração), e o fluxo assistido de 1 clique **"Enviar confirmação no WhatsApp"** que abre o WhatsApp com mensagem personalizada pronta + link do **Comprovante** e controla visualmente quais **Pedidos** já estão como `WhatsApp enviado` ou `Pendente`.

**Blocked by:** 02: Criação de Pedido, Reserva Atômica, Pix Estático e Expiração Automática; 04: Autenticação de Organizador e Gestão Multi-Campanhas

**Status:** ready-for-agent

- [ ] O painel da **Campanha** apresenta indicadores atualizados de valor total arrecadado (`Pago`), valor pendente em **Reservas**, **Números** livres/reservados/pagos e total de **Pedidos** pagos aguardando envio de confirmação no WhatsApp.
- [ ] O **Organizador** consegue listar os **Pedidos** da **Campanha**, buscar por nome do **Participante**, WhatsApp ou **Número**, e filtrar por status do **Pedido**, método de pagamento e status de WhatsApp (`Pendente` ou `WhatsApp enviado`).
- [ ] O **Organizador** consegue confirmar manualmente um **Pedido** pendente (marcando seus **Números** como `Pago` e registrando quem confirmou e quando) ou cancelar uma **Reserva** (liberando seus **Números** imediatamente).
- [ ] Caso o **Organizador** tente confirmar um **Pedido** recém-expirado cujos **Números** ainda estejam todos livres, o sistema reativa e confirma o **Pedido**; caso algum **Número** já tenha sido ocupado por outro **Participante**, o sistema impede sobrescrita e informa exatamente quais **Números** conflitaram.
- [ ] Em qualquer **Pedido** `Pago`, clicar em **"Enviar confirmação no WhatsApp"** abre o link oficial do WhatsApp para o número do **Participante** com mensagem amigável pré-preenchida (nome, **Campanha**, **Números** garantidos, valor e link direto do **Comprovante**) e marca o **Pedido** como `WhatsApp enviado`.
- [ ] O **Organizador** pode alternar manualmente o marcador entre `WhatsApp enviado` e `Pendente` para reenvio ou ajuste operacional.
- [ ] Testes automatizados validam cálculos do painel, filtros, confirmação manual, conflito pós-expiração, geração da mensagem/URL de WhatsApp e transição de status de envio.
