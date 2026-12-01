# 06: Exportação CSV para Tesouraria e Sorteio / Registro de Ganhador

**What to build:** Permitir que o **Organizador** exporte a qualquer momento um arquivo CSV contendo todos os **Números** com status `Pago` da **Campanha** (para prestação de contas na tesouraria da igreja e conferência de sorteios externos) e realize o fechamento da **Campanha** tanto informando manualmente o **Número** ganhador (ex.: resultado da Loteria Federal) quanto executando um sorteio aleatório auditável diretamente no painel apenas entre os **Números** pagos, exibindo o resultado e o nome do ganhador com destaque na página pública da **Campanha**.

**Blocked by:** 02: Criação de Pedido, Reserva Atômica, Pix Estático e Expiração Automática; 04: Autenticação de Organizador e Gestão Multi-Campanhas

**Status:** ready-for-agent

- [ ] No painel da **Campanha**, o **Organizador** pode baixar um arquivo CSV bem formatado (compatível com Excel/Planilhas) listando exclusivamente os **Números** com status `Pago`, incluindo número formatado, nome do **Participante**, WhatsApp, e-mail (se houver), método de pagamento, data de confirmação e código do **Pedido**.
- [ ] O **Organizador** pode registrar manualmente o **Número** vencedor de uma **Campanha** (validando ou sinalizando claramente se o **Número** informado está `Pago` e vinculando automaticamente o nome do **Participante** correspondente quando houver).
- [ ] O **Organizador** pode acionar um sorteio aleatório interno que seleciona de forma justa e auditável um vencedor exclusivamente entre os **Números** com status `Pago` da **Campanha** (recusando sortear se não houver nenhum **Número** pago) e grava data/hora e registro de auditoria da apuração.
- [ ] Quando uma **Campanha** possui ganhador definido, sua página pública destaca claramente o **Número** sorteado e o nome do **Participante** contemplado (mantendo WhatsApp e e-mail privados) e impede novas **Reservas** quando a **Campanha** estiver `Encerrada`.
- [ ] Testes automatizados validam o conteúdo exato do CSV exportado, o registro manual de ganhador, as regras e auditoria do sorteio aleatório apenas entre **Números** pagos e a exibição pública com privacidade preservada.
