GOAL:    O espectador entende em 35 segundos os 4 passos simples para participar da rifa Acampamento de Jovens 2027 no Sorteiaê e sente confiança para abrir o link e garantir seus números.
OUTPUT:  HyperFrames, 1080 x 1920 (9:16), 30 fps
TIME:    35 s x 30 fps = 1050 frames (sem áudio sintetizado; ritmo visual de 2-4 s por batida para leitura confortável no mudo)
LOOK:    ground #f4f6f3 (sage-cream do Sorteiaê) com textura sutil de grade de bilhete; ink #0f231b; muted #4c6057;
         primary #146c43 (verde-pinho Sorteiaê); accent #c26a0a / #fef3c7 (âmbar/creme para prêmios e aguardando);
         display face: Bricolage Grotesque 700/800, 56-68 px, tracking -0.025em;
         body face: DM Sans 500/600/700, 28-34 px;
         mono face: JetBrains Mono 600/700 (tabular-nums para números da rifa e valores);
         medium: UI real do produto Sorteiaê em card-bilhete (.ticket-card com picote lateral .ticket-perforation) + fotos reais capturadas (empado.jpg, bolo-caseiro.jpg, og-image.jpg);
         light and depth: contact shadow 0 18px 40px rgba(15, 35, 27, 0.10), border 1px solid #dce3dc.
         safe-zone: todo texto e UI principal dentro de x=[120, 780] (largura 660 px) e y=[292, 1248] (altura 956 px).
OBJECTS: bolha de WhatsApp do grupo da igreja, card de campanha Sorteiaê com fotos do combo CakessMaju, grade numérica 001-020, modal Finalizar Pedido, QR Code Pix + Copia e Cola, banner de Pix enviado do banco, bilhete digital confirmado.
MOTION:  enter: expo.out / power4.out (0.35-0.45 s); move: power2.inOut (0.4-0.55 s); exit: power3.in (0.25 s);
         tactile tap: scale 1 -> 0.92 -> 1 (0.18 s) com anel de clique discreto apenas no ponto de toque;
         staggers: 0.06-0.10 s entre elementos.
SHOTS:
  s01-whatsapp      (0.0s - 5.0s,   frames 0-150):    Mensagem no grupo "Jovens Manancial" com preview do link; cursor toca no card do link.
  s02-premios       (5.0s - 11.0s,  frames 150-330):  Página da campanha abre; foco no cabeçalho R$ 10,00 e card dourado Prêmio do sorteio (Empadão + Bolo CakessMaju).
  s03-numeros       (11.0s - 18.0s, frames 330-540):  Grade de números 001-020; cursor seleciona 005, 012, 018; barra soma R$ 30,00 e clica Participar.
  s04-checkout      (18.0s - 24.5s, frames 540-735):  Modal Finalizar Pedido preenche Lucas Oliveira + WhatsApp e clica Gerar Pix.
  s05-pix-confirm   (24.5s - 31.0s, frames 735-930):  QR Code + Copia e Cola copiado -> notificação do banco "Pix enviado" -> status muda para "Pagamento confirmado!" com bilhete.
  s06-cta           (31.0s - 35.0s, frames 930-1050): Bilhete final com marca SO Sorteiaê, título Acampamento de Jovens 2027 e URL da campanha.
BANNED:  fundo preto/azul-marinho vazio, glow/neon/partículas, gradientes roxos/azuis, glassmorphism genérico, serifada com itálico em papel creme, labels "01 / 02", 3 cards em linha, logo fixo no canto, títulos que se movem após pousar, fade+slide-up idêntico em todas as cenas.
QA:      verificar frames em 0.5s, 3.6s, 7.5s, 14.5s, 21.0s, 27.5s, 29.5s, 33.0s — checar zona segura, legibilidade (>=28px), carregamento de fontes e imagens reais.
