# 02: Criação de Pedido, Reserva Atômica, Pix Estático e Expiração Automática

**What to build:** Permitir que o **Participante** finalize a escolha de **Números** registrando um **Pedido** com nome completo e WhatsApp obrigatórios, e-mail opcional e escolha entre `Pix` ou `Dinheiro` (quando habilitado na **Campanha**). A confirmação deve criar uma **Reserva** atômica impedindo que dois **Participantes** obtenham o mesmo **Número** simultaneamente, exibir apenas o nome do **Participante** nos **Números** ocupados da grade pública, apresentar imediatamente o QR Code escaneável e o código Copia e Cola no padrão oficial BR Code (com CRC16 e valor total exato) quando a **Campanha** estiver em `Pix Estático` (ou instruções presenciais quando `Dinheiro`), e liberar automaticamente os **Números** de volta para `Disponível` assim que o prazo de expiração da **Reserva** vencer sem pagamento.

**Blocked by:** 01: Fundação e Vitrine Pública da Campanha ("Acampamento de Jovens")

**Status:** ready-for-agent

- [ ] O formulário de fechamento do **Pedido** exige nome completo e WhatsApp válido, aceita e-mail como opcional e permite escolher entre `Pix` e `Dinheiro` (respeitando a configuração da **Campanha**).
- [ ] A criação do **Pedido** ocorre de forma atômica: se qualquer **Número** selecionado já estiver `Reservado` ou `Pago`, o **Pedido** é recusado informando claramente quais **Números** ficaram indisponíveis, jamais gerando duplicidade.
- [ ] Ao criar o **Pedido**, os **Números** passam para `Reservado` na grade pública exibindo unicamente o nome do **Participante** (nunca expondo WhatsApp nem e-mail).
- [ ] Para **Pedidos** via `Pix` em **Campanhas** com `Pix Estático`, a tela do **Pedido** exibe o QR Code escaneável, o código Copia e Cola válido segundo o padrão EMVCo / BR Code (com chave Pix, beneficiário, cidade, identificador curto e valor exato) e a contagem/horário de expiração da **Reserva**.
- [ ] Para **Pedidos** via `Dinheiro`, a tela exibe instruções claras para acerto com o **Organizador** e o prazo limite da **Reserva**.
- [ ] **Reservas** não pagas cujo prazo de expiração tenha vencido são automaticamente marcadas como expiradas nas leituras e novas operações, devolvendo seus **Números** ao estado `Disponível`.
- [ ] Testes automatizados exercitam concorrência/duplicidade, privacidade pública, geração determinística do BR Code com CRC16 e expiração controlada via relógio injetável na costura do **Core**.
