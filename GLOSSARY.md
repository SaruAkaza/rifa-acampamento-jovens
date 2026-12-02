# Ação entre Amigos (Arrecadação da Igreja)

Sistema web multi-campanhas para gerenciar escolhas de números, pagamentos e confirmações de ações de arrecadação de fundos da igreja (iniciando pelo Acampamento de Jovens).

## Language

**Campanha**:
Uma ação de arrecadação configurável com título, descrição, fotos do prêmio ou causa, quantidade de **Números**, valor unitário, regra de sorteio e prazo de expiração de **Reserva**.
_Avoid_: Rifa, Evento, Ação

**Número**:
Uma unidade numerada pertencente a uma **Campanha**, com estado persistido (`Disponível`, `Reservado` ou `Pago`) e estado temporário na tela (`Selecionado`).
_Avoid_: Cota, Bilhete, Ticket

**Pedido**:
Uma solicitação feita por um **Participante** para adquirir um ou mais **Números** de uma **Campanha**, registrando método de pagamento (`Pix`, `Cartão` ou `Dinheiro`), status de confirmação e controle de envio manual via WhatsApp (`WhatsApp enviado` ou `Pendente`).
_Avoid_: Compra, Transação

**Modo de Pix**:
Configuração de uma **Campanha** que define se **Pedidos** pagos via Pix usam `Pix Estático` (taxa zero, confirmação manual pelo **Organizador**) ou `Pix Automático` (confirmação instantânea via gateway).
_Avoid_: Tipo de pagamento, Gateway

**Comprovante**:
Registro visual de confirmação de um **Pedido** com status `Pago`, exibindo os **Números** garantidos e os dados da **Campanha** para o **Participante**.
_Avoid_: Recibo, Nota

**Reserva**:
O bloqueio temporário de um ou mais **Números** vinculados a um **Pedido** ainda não pago, que expira automaticamente após o prazo configurado na **Campanha**.
_Avoid_: Trava, Pré-compra

**Participante**:
A pessoa que escolhe **Números** e registra um **Pedido** em uma **Campanha**.
_Avoid_: Comprador, Cliente, Usuário

**Organizador**:
O responsável da igreja autorizado a criar e editar **Campanhas**, acompanhar **Pedidos**, confirmar pagamentos manuais e enviar confirmações manuais via WhatsApp.
_Avoid_: Admin, Operador
