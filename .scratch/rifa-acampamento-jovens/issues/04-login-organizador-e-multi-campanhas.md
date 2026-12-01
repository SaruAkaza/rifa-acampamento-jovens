# 04: Autenticação de Organizador e Gestão Multi-Campanhas

**What to build:** Construir o acesso seguro ao painel administrativo para **Organizadores** (login por e-mail e senha com sessão assinada e saída segura), o gerenciamento de contas da equipe (listagem e cadastro de novos **Organizadores** da igreja) e o cadastro/edição completo de múltiplas **Campanhas**, permitindo configurar textos, fotos (upload local gratuito ou URL), quantidade de **Números**, valor unitário, limite máximo por **Pedido**, prazo de expiração de **Reserva**, **Modo de Pix** (`Pix Estático` ou `Pix Automático`), aceitação de `Dinheiro`, regra de sorteio e status da **Campanha** (`Rascunho`, `Ativa`, `Encerrada`).

**Blocked by:** 01: Fundação e Vitrine Pública da Campanha ("Acampamento de Jovens")

**Status:** ready-for-agent

- [ ] Rotas e ações administrativas exigem sessão válida de **Organizador** autenticado por e-mail e senha com hash seguro, redirecionando acessos não autenticados para a tela de login.
- [ ] Um **Organizador** autenticado consegue cadastrar novos **Organizadores** informando nome, e-mail único e senha, permitindo que múltiplos membros da igreja operem o painel.
- [ ] Um **Organizador** consegue criar novas **Campanhas** e editar **Campanhas** existentes definindo título, slug único para URL, subtítulo/causa, descrição, prêmio, regra de sorteio, quantidade de **Números**, valor por **Número**, limite por **Pedido**, prazo de expiração de **Reserva** e status (`Rascunho`, `Ativa`, `Encerrada`).
- [ ] Reduções inválidas na quantidade total de **Números** de uma **Campanha** que já possua **Números** reservados ou pagos acima do novo limite são bloqueadas com mensagem clara.
- [ ] O **Organizador** consegue enviar imagens localmente pelo navegador ou informar URLs de fotos para ilustrar a **Campanha**, exibindo-as na vitrine pública sem custo externo.
- [ ] O **Organizador** consegue alternar por **Campanha** o **Modo de Pix** (`Pix Estático` informando chave Pix, recebedor e cidade, ou `Pix Automático` informando credenciais do gateway) e habilitar/desabilitar pagamento em `Dinheiro`, sem jamais expor credenciais sensíveis em páginas públicas.
- [ ] Testes automatizados validam autenticação, autorização, criação/edição de múltiplas **Campanhas** e proteções de integridade através do **Core**.
