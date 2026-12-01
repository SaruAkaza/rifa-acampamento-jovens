# 01: Fundação e Vitrine Pública da Campanha ("Acampamento de Jovens")

**What to build:** Inicializar a aplicação web funcional com banco relacional local, suíte de testes automatizados na costura principal do **Core** e carga inicial (seed) contendo um **Organizador** padrão e a **Campanha** ativa "Acampamento de Jovens". O **Participante** deve conseguir abrir a página inicial listando as **Campanhas** ativas e acessar a página pública da **Campanha** para visualizar fotos do prêmio ou causa, descrição, regra de sorteio, contadores em tempo real (`Disponível`, `Reservado`, `Pago`), grade responsiva de **Números** formatados com zeros à esquerda, filtro rápido por status, seleção manual de múltiplos **Números**, ferramenta de **Escolha rápida** aleatória respeitando o limite por **Pedido** e barra fixa de resumo atualizando quantidade e valor total.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] A carga inicial cria automaticamente um **Organizador** padrão e a **Campanha** ativa "Acampamento de Jovens" pronta para visualização no navegador.
- [ ] A página inicial lista as **Campanhas** com status ativo e permite navegar para a página pública de cada **Campanha**.
- [ ] A página pública da **Campanha** exibe título, descrição, fotos, regra de sorteio, valor unitário e contadores de **Números** disponíveis, reservados e pagos.
- [ ] A grade de **Números** formata os rótulos com zeros à esquerda conforme o total da **Campanha** (ex.: `001` a `500`), distingue visualmente os 4 estados (`Disponível`, `Selecionado`, `Reservado`, `Pago`) e permite filtrar por status (`Todos`, `Disponíveis`, `Reservados`, `Pagos`).
- [ ] Clicar em **Números** disponíveis alterna o estado `Selecionado` na sessão do **Participante**, atualizando imediatamente quantidade, lista de escolhidos e valor total no resumo do **Pedido**.
- [ ] O bloco de **Escolha rápida** seleciona aleatoriamente a quantidade solicitada apenas entre **Números** disponíveis, permite limpar a seleção e impede ultrapassar o limite máximo de **Números** por **Pedido** configurado na **Campanha**.
- [ ] A suíte de testes automatizados valida as consultas públicas e invariantes de seleção/limite através da interface pública do **Core** contra um banco SQLite real isolado.
