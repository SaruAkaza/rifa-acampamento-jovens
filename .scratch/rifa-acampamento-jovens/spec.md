# Sistema Multi-Campanhas de Ação entre Amigos (Acampamento de Jovens)

Status: ready-for-agent

## Problem Statement

A igreja precisa arrecadar fundos para o **Acampamento de Jovens** (e futuros propósitos comunitários) permitindo que membros e amigos escolham **Números**, realizem o pagamento de forma simples pelo celular ou computador e recebam confirmação clara de que seus **Números** foram garantidos. Hoje, controlar escolhas em papel ou planilhas gera risco de duas pessoas escolherem o mesmo **Número**, reservas esquecidas que travam vendas, retrabalho manual para conferir quem pagou e dificuldade para avisar cada **Participante** — especialmente aqueles que usam apenas WhatsApp e não acompanham e-mail. Além disso, a igreja deseja operar inicialmente com custo zero (sem mensalidades nem serviços pagos obrigatórios), mantendo liberdade para optar entre taxa zero no Pix manual ou baixa automática via gateway em campanhas maiores, e podendo migrar o banco de dados local para um servidor próprio no futuro sem retrabalho.

## Solution

Um web app responsivo e multi-campanhas para gestão completa de arrecadações da igreja, começando já pré-configurado com uma **Campanha** inaugural para o **Acampamento de Jovens**.

Para o **Participante**, a página pública da **Campanha** apresenta as fotos do prêmio ou da causa, descrição, regras do sorteio, estatísticas de progresso, grade interativa de **Números** com cores por estado (`Disponível`, `Selecionado`, `Reservado` e `Pago`), ferramenta de **Escolha rápida** aleatória, filtros por status e resumo em tempo real do **Pedido**. No fechamento, o **Participante** informa nome completo, WhatsApp (obrigatórios) e e-mail (opcional), escolhe entre `Pix` ou `Dinheiro`, recebe imediatamente o QR Code Pix oficial (padrão BR Code) e o código Copia e Cola com valor exato, acompanha a mudança de status para `Pago` com exibição do **Comprovante** e pode consultar todos os seus **Pedidos** a qualquer momento na área **Meus Números** usando seu WhatsApp. Na grade pública, **Números** ocupados mostram apenas o nome do **Participante**, preservando sua privacidade.

Para o **Organizador**, um painel protegido por e-mail e senha permite criar e configurar múltiplas **Campanhas** (quantidade de **Números**, valor unitário, limite por **Pedido**, prazo de expiração de **Reserva**, fotos, regra de sorteio e **Modo de Pix** entre `Pix Estático` taxa zero e `Pix Automático` via Mercado Pago), visualizar e filtrar **Pedidos**, confirmar pagamentos manuais (`Pix Estático` ou `Dinheiro`), acionar com 1 clique o envio manual da mensagem pronta de confirmação no WhatsApp marcando cada **Pedido** como `WhatsApp enviado` ou `Pendente`, exportar os **Números** pagos em CSV e conduzir ou registrar o resultado do sorteio. Em ambiente local de desenvolvimento, um simulador permite aprovar pagamentos sem movimentar dinheiro real.

## User Stories

1. Como um **Participante**, quero ver a lista de **Campanhas** ativas ou acessar diretamente o link da **Campanha** do Acampamento de Jovens, para que eu entenda a causa, o prêmio e como contribuir.
2. Como um **Participante**, quero visualizar fotos do prêmio ou da causa, descrição detalhada, valor por **Número**, regra do sorteio e contadores de **Números** disponíveis, reservados e pagos, para que eu tenha transparência antes de escolher.
3. Como um **Participante**, quero ver a grade completa de **Números** formatados com zeros à esquerda (ex.: `001` a `500`) e diferenciados visualmente entre `Disponível`, `Selecionado`, `Reservado` e `Pago`, para que eu identifique rapidamente quais posso escolher.
4. Como um **Participante**, quero filtrar a grade de **Números** por status (`Todos`, `Disponíveis`, `Reservados`, `Pagos`), para que eu encontre **Números** livres com facilidade mesmo em **Campanhas** grandes.
5. Como um **Participante**, quero clicar em múltiplos **Números** disponíveis para marcá-los ou desmarcá-los como `Selecionado` e ver a quantidade e o valor total atualizados na hora no resumo do **Pedido**, para que eu controle quanto vou pagar antes de confirmar.
6. Como um **Participante**, quero usar a função **Escolha rápida** informando uma quantidade desejada para selecionar automaticamente **Números** disponíveis aleatórios (e poder limpar a seleção), para que eu escolha rápido sem precisar procurar um por um.
7. Como um **Participante**, quero ser impedido de selecionar mais **Números** do que o limite máximo por **Pedido** configurado na **Campanha** (padrão 50), para que uma única pessoa não bloqueie indevidamente toda a grade.
8. Como um **Participante**, quero clicar em um **Número** `Reservado` ou `Pago` e ver apenas o nome do **Participante** associado (sem expor WhatsApp nem e-mail), para que haja transparência comunitária com proteção de dados pessoais.
9. Como um **Participante**, quero finalizar meu **Pedido** informando obrigatoriamente meu nome completo e WhatsApp, e opcionalmente meu e-mail, para que mesmo quem não usa e-mail consiga participar sem barreiras.
10. Como um **Participante**, quero escolher entre pagar via `Pix` ou `Dinheiro` (quando habilitado na **Campanha**), para que eu utilize a forma de pagamento mais acessível para mim.
11. Como um **Participante**, quero ser avisado claramente caso algum **Número** que selecionei tenha acabado de ser reservado por outra pessoa no exato instante da confirmação, sem perder o restante da minha seleção, para que nunca ocorra venda duplicada do mesmo **Número**.
12. Como um **Participante** que escolheu `Pix`, quero visualizar imediatamente após criar o **Pedido** o QR Code Pix escaneável, o código Pix Copia e Cola com o valor total exato e o prazo de vencimento da minha **Reserva**, para que eu pague sem erro de digitação de valor.
13. Como um **Participante** que escolheu `Dinheiro`, quero ver instruções claras para combinar o pagamento presencial com o **Organizador** e o prazo limite da minha **Reserva**, para que meus **Números** fiquem guardados até o acerto.
14. Como um **Participante**, quero que a página do meu **Pedido** reflita automaticamente quando o pagamento for confirmado e exiba meu **Comprovante** de sucesso com os **Números** garantidos e dados da **Campanha**, para que eu tenha certeza de que minha participação está validada.
15. Como um **Participante**, quero um botão no meu **Comprovante** para copiar ou compartilhar os detalhes do meu **Pedido** pago no meu próprio WhatsApp, para guardar meu registro facilmente.
16. Como um **Participante** que informou e-mail no **Pedido**, quero receber um e-mail automático de confirmação com meu **Comprovante** assim que o **Pedido** passar para `Pago`, para ter um registro adicional na minha caixa de entrada.
17. Como um **Participante**, quero acessar a área **Meus Números** informando meu WhatsApp para listar todos os meus **Pedidos** na **Campanha**, recuperar o QR Code/Copia e Cola de uma **Reserva** pendente ou reabrir meu **Comprovante** de **Pedidos** pagos, para que eu não perca acesso caso feche o navegador.
18. Como um **Sistema**, quero liberar automaticamente de volta para `Disponível` os **Números** de qualquer **Reserva** cujo prazo de expiração tenha vencido sem confirmação de pagamento, marcando o **Pedido** como expirado, para que **Números** abandonados voltem a ficar disponíveis para outros **Participantes**.
19. Como um **Organizador**, quero entrar em um painel administrativo protegido por e-mail e senha, para que apenas responsáveis autorizados da igreja gerenciem **Campanhas** e **Pedidos**.
20. Como um **Organizador**, quero cadastrar novos **Organizadores** no painel administrativo, para que outros membros da equipe do Acampamento de Jovens ajudem na operação.
21. Como um **Organizador**, quero criar e editar **Campanhas** definindo título, identificador amigável na URL (slug), descrição, meta/causa, prêmio, regra de sorteio, quantidade total de **Números**, valor por **Número**, limite máximo por **Pedido**, status da **Campanha** (rascunho, ativa, encerrada) e prazo de expiração de **Reserva**, para reutilizar o sistema em qualquer arrecadação futura da igreja.
22. Como um **Organizador**, quero enviar fotos locais ou informar URLs de imagens para ilustrar cada **Campanha**, para apresentar visualmente o prêmio ou o evento sem depender de armazenamento pago.
23. Como um **Organizador**, quero configurar em cada **Campanha** o **Modo de Pix** (`Pix Estático` taxa zero com chave Pix, nome do recebedor e cidade, ou `Pix Automático` via credenciais do Mercado Pago) e se aceita `Dinheiro`, para equilibrar custo zero e automação conforme o porte da arrecadação.
24. Como um **Organizador**, quero visualizar um resumo financeiro e operacional por **Campanha** (total arrecadado confirmado, valor pendente em **Reservas**, **Números** livres/reservados/pagos e fila de confirmações de WhatsApp pendentes), para acompanhar a meta do Acampamento de Jovens em tempo real.
25. Como um **Organizador**, quero listar, buscar (por nome, WhatsApp ou **Número**) e filtrar os **Pedidos** de uma **Campanha** por status (`Reservado`, `Pago`, `Expirado`, `Cancelado`), método de pagamento e status de WhatsApp (`Pendente` ou `WhatsApp enviado`), para localizar qualquer atendimento em segundos.
26. Como um **Organizador**, quero confirmar manualmente o pagamento de um **Pedido** pendente (seja `Pix Estático` após conferir o extrato ou `Dinheiro`) ou cancelar uma **Reserva**, para converter os **Números** em `Pago` e liberar imediatamente o **Comprovante** ao **Participante**.
27. Como um **Organizador**, quero clicar em **"Enviar confirmação no WhatsApp"** em qualquer **Pedido** `Pago` para abrir o WhatsApp já endereçado ao telefone do **Participante** com uma mensagem cordial pré-preenchida (contendo nome, **Campanha**, **Números** pagos, valor total e link direto do **Comprovante**) e marcar o **Pedido** como `WhatsApp enviado`, para atender manualmente quem não olha e-mail sem esquecer ninguém nem enviar mensagens duplicadas.
28. Como um **Organizador**, quero poder alternar manualmente a marcação entre `WhatsApp enviado` e `Pendente` caso precise reenviar ou corrigir o controle, para manter a fila de atendimento fiel à realidade.
29. Como um **Organizador**, quero exportar em arquivo CSV a relação completa de **Números** pagos (com número formatado, nome do **Participante**, WhatsApp, data de pagamento e código do **Pedido**), para auditoria da tesouraria da igreja e conferência externa de sorteios.
30. Como um **Organizador**, quero registrar manualmente o **Número** ganhador (por exemplo, apurado pela Loteria Federal) ou executar um sorteio aleatório auditável apenas entre os **Números** com status `Pago` (gravando data/hora e semente/registro de auditoria) e exibir o resultado na página pública da **Campanha**, para encerrar a ação com total transparência.
31. Como um **Desenvolvedor/Organizador em ambiente local**, quero contar com uma **Campanha** inicial do "Acampamento de Jovens" e um **Organizador** inicial criados via seed, além de um botão de simulação de pagamento aprovado visível exclusivamente em ambiente de desenvolvimento, para testar todo o ciclo de ponta a ponta localmente sem gastar um centavo.

## Implementation Decisions

- **Arquitetura em Módulo Profundo único (`Core` do domínio):**
  - Toda a regra de negócio da aplicação residirá em um único **Module** profundo de domínio, posicionado imediatamente abaixo da camada fina web (rotas HTTP e telas Next.js).
  - As páginas, ações e rotas Next.js atuarão apenas como tradutores de entrada/saída HTTP, sessão de cookie e renderização visual, delegando todas as validações, transições de estado e consultas ao **Core**.
  - A **Interface** pública do **Core** exporá operações coesas orientadas ao domínio: gestão de **Organizadores** e autenticação; criação/edição/consulta pública e administrativa de **Campanhas**; criação atômica de **Pedidos** com **Reserva** ou seleção aleatória (**Escolha rápida**); expiração de **Reservas** vencidas; consulta pública de **Meus Números** e **Comprovante**; confirmação de pagamento (manual pelo **Organizador** ou automática via webhook/simulador); marcação e geração de link de mensagem de WhatsApp; exportação CSV de **Números** pagos; e apuração/registro de ganhador.

- **Costuras internas (*Internal Seams*) e Adaptadores reais:**
  - Apenas três dependências variáveis serão injetadas na criação do **Core**:
    1. **Adaptador de Gateway Pix (`Pix Automático`):** possui dois **Adapters** reais desde o início — um adaptador para a API Pix do Mercado Pago (criação de cobrança dinâmica e validação/consulta de notificação webhook) e um adaptador Simulador Local (gera payload Pix de teste e permite disparo local de confirmação em desenvolvimento e testes automatizados).
    2. **Adaptador de Notificação por E-mail:** possui dois **Adapters** reais — um adaptador para provedor gratuito em produção (Resend) e um adaptador de Preview/Log Local (registra os e-mails disparados localmente sem exigir conta ou chave externa). Falhas no envio de e-mail nunca devem reverter a confirmação de pagamento de um **Pedido**.
    3. **Relógio (`Clock`):** função injetável fornecendo o instante atual, permitindo avanço determinístico do tempo nos testes de expiração de **Reserva**.
  - A geração do payload **Pix Estático** (padrão EMVCo / BR Code do Banco Central com cálculo de CRC16-CCITT, chave Pix, nome e cidade normalizados sem acentos, valor exato do **Pedido** e identificador curto do **Pedido** no campo `txid`) é determinística e pura, ficando encapsulada dentro do próprio **Core** sem costura externa.

- **Modelagem de dados e portabilidade de banco (Prisma + SQLite agora, PostgreSQL/MySQL no futuro):**
  - O banco de dados local usará SQLite gerenciado via Prisma ORM, utilizando apenas tipos escalares, chaves estrangeiras, índices e transações suportados de forma idêntica por SQLite, PostgreSQL e MySQL (evitando recursos exclusivos de um único banco, valores monetários em ponto flutuante — armazenando valores sempre em centavos inteiros — e arrays nativos).
  - Entidades principais do schema:
    - **Organizador:** identificador, nome, e-mail único, hash seguro de senha, data de criação.
    - **Campanha:** identificador, slug único, título, subtítulo/causa, descrição, lista serializada ou tabela relacionada de imagens da **Campanha**, descrição do prêmio, regra do sorteio, status (`DRAFT`, `ACTIVE`, `CLOSED`), quantidade total de **Números**, valor unitário em centavos, limite máximo de **Números** por **Pedido**, prazo de expiração de **Reserva** em minutos, **Modo de Pix** (`STATIC` ou `AUTOMATIC`), aceitação de `Dinheiro` (booleano), chave Pix / recebedor / cidade (para `Pix Estático`), referência/configuração de credencial para `Pix Automático`, **Número** ganhador opcional, nome do ganhador e metadados de auditoria do sorteio.
    - **Pedido:** identificador, código público curto legível, referência à **Campanha**, nome completo do **Participante**, WhatsApp normalizado (apenas dígitos com DDD), e-mail opcional, método de pagamento (`PIX` ou `CASH`), valor total em centavos, status do **Pedido** (`RESERVED`, `PAID`, `EXPIRED`, `CANCELLED`), instante de expiração da **Reserva**, payload Pix Copia e Cola, imagem/dados do QR Code ou identificador externo do gateway, instante de pagamento, identificador do **Organizador** que confirmou manualmente (quando aplicável), status de envio manual no WhatsApp (`PENDING` ou `SENT`) e instante de envio no WhatsApp.
    - **Alocação de Número:** registro vinculando `(Campanha, Número inteiro)` ao **Pedido** ativo. Para impedir concorrência/venda dupla sob acessos simultâneos, a criação de **Pedido** executa em transação atômica garantindo unicidade de `(Campanha, Número)` entre **Pedidos** ativos (`RESERVED` ou `PAID`), liberando ou desvinculando o assento quando um **Pedido** passa para `EXPIRED` ou `CANCELLED` (mantendo histórico dos **Números** originalmente solicitados no próprio **Pedido** para auditoria).

- **Ciclo de vida da Reserva e expiração sem processos externos obrigatórios:**
  - Para funcionar perfeitamente em ambiente local e hospedagens gratuitas serverless sem depender de um servidor de cron dedicado, o **Core** reconcilia automaticamente **Reservas** vencidas (`expiresAt <= agora` e status `RESERVED` → `EXPIRED`, liberando seus **Números**) de forma preguiçosa e atômica antes de leituras da grade, seleções aleatórias e novas criações de **Pedido**, além de expor uma operação explícita de limpeza que pode ser chamada sob demanda ou por agendamento futuro.
  - Se um pagamento válido (via webhook de `Pix Automático` ou confirmação manual do **Organizador**) chegar para um **Pedido** recém-expirado cujos **Números** ainda estejam todos livres, o **Core** permite reativar e confirmar o **Pedido**; caso algum **Número** já tenha sido tomado por outro **Participante**, o **Core** sinaliza conflito claro no painel do **Organizador** para estorno ou realocação manual.

- **Privacidade e Segurança:**
  - Endpoints e projeções públicas da **Campanha** jamais retornam WhatsApp, e-mail, chave de gateway ou notas internas; para cada **Número** ocupado retornam apenas estado (`Reservado` ou `Pago`) e nome de exibição do **Participante**.
  - A consulta **Meus Números** recebe o WhatsApp normalizado e retorna apenas os **Pedidos** vinculados àquele telefone na **Campanha** (ou em todas as **Campanhas** ativas), permitindo abrir o QR Code pendente ou o **Comprovante**.
  - O painel do **Organizador** usa sessão autenticada via cookie `HttpOnly` assinado, com hash de senha seguro (`scrypt`/`bcrypt`).
  - O endpoint/ação do Simulador Local de pagamento verifica explicitamente que o ambiente não é produção (`NODE_ENV !== 'production'`), recusando qualquer chamada fora de desenvolvimento/teste.

- **Experiência Visual e Fluxo de WhatsApp:**
  - Layout inspirado na clareza do modelo de referência (cartões claros arredondados, cabeçalho da **Campanha** com progresso, grade responsiva de **Números** com legenda fixa de 4 cores, barra inferior/lateral fixa de resumo do **Pedido** no celular e desktop), refinado para leitura rápida em telas móveis.
  - O gerador de link de WhatsApp para o **Organizador** monta uma URL `https://wa.me/55<whatsapp>?text=...` com mensagem amigável personalizada confirmando os **Números** pagos na **Campanha** e incluindo o link direto para visualização do **Comprovante**.

## Testing Decisions

- **O que define um bom teste neste projeto:**
  - Testes devem verificar exclusivamente **comportamento observável através da Interface pública**, nunca detalhes internos de implementação, estrutura de tabelas privadas ou chamadas de funções auxiliares internas.
  - Cada teste prepara o cenário pela própria **Interface** do módulo (ex.: criar **Campanha** → criar **Pedido** → avançar relógio ou confirmar pagamento) e valida o resultado observando os retornos e estados públicos subsequentes.

- **Quais módulos serão testados e em qual costura:**
  - **Costura principal única (`Core` do domínio + SQLite real):** A suíte principal de integração/TDD exercitará a **Interface** do **Core** conectada a um banco SQLite real isolado por teste, injetando o `Clock` determinístico, o `Simulador Local` de Pix e o `Preview Local` de e-mail. Cobrirá:
    - Criação e configuração de múltiplas **Campanhas** e limites por **Pedido**;
    - Seleção manual e **Escolha rápida** aleatória respeitando disponibilidade;
    - Proteção contra concorrência/duplicidade ao tentar reservar **Números** já `Reservados` ou `Pagos`;
    - Expiração automática de **Reservas** após avanço do `Clock` e consequente liberação dos **Números**;
    - Geração válida de payload BR Code (incluindo CRC16 e valor exato) no modo `Pix Estático` e criação/baixa idempotente via webhook no modo `Pix Automático`;
    - Privacidade da projeção pública (ausência total de WhatsApp e e-mail na grade pública) e consulta **Meus Números** por WhatsApp;
    - Confirmação manual pelo **Organizador**, geração da mensagem/link de WhatsApp, controle de status `Pendente` / `WhatsApp enviado` e disparo do adaptador de e-mail opcional;
    - Exportação CSV fiel apenas dos **Números** `Pagos` e regras de sorteio aleatório auditável / registro manual de ganhador;
    - Autenticação de **Organizador** e bloqueio do simulador em modo produção.
  - **Verificação visual / ponta a ponta:** Fluxo principal da interface web validado em navegador real (criação de **Pedido** pelo **Participante**, visualização do QR Code, aprovação no simulador local, exibição do **Comprovante** e operação no painel do **Organizador**).

- **Prior art:**
  - Repositório greenfield; adotaremos **Vitest** para testes rápidos em TypeScript contra a **Interface** do **Core**.

## Out of Scope

- Pagamento via cartão de crédito, cartão de débito ou boleto bancário.
- Integração paga ou não-oficial de disparo automático em massa via API de WhatsApp (o envio via WhatsApp nesta versão é assistido em 1 clique pelo **Organizador**, com zero custo e zero risco de bloqueio de número da igreja).
- Serviços pagos de armazenamento de imagens em nuvem (S3/Cloudinary pagos).
- Consulta automática externa aos resultados da Loteria Federal (o **Organizador** informa o número apurado ou usa o sorteador interno auditável).
- Multi-tenancy comercial entre múltiplas organizações/igrejas independentes com cobrança de assinatura.
- Aplicativos nativos publicados na App Store ou Google Play (o sistema será um web app mobile-first acessível direto pelo navegador).

## Further Notes

- **Seed inicial pronto para uso:** O comando de inicialização local já criará um **Organizador** inicial e uma **Campanha** demonstrativa intitulada **"Acampamento de Jovens"** configurada em `Pix Estático` (taxa zero) e `Dinheiro`, permitindo testar imediatamente após subir o projeto.
- **Caminho de migração para o banco futuro:** Como toda persistência passa pelo Prisma dentro do **Core** usando centavos inteiros e tipos relacionais universais, apontar o sistema no futuro para um servidor PostgreSQL ou MySQL próprio exigirá apenas ajustar o `provider` e a `DATABASE_URL` e rodar as migrações.
