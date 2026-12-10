# Review — Rifa Acampamento de Jovens 2027 (9:16)

## Checks
- `hyperframes check --json`: passed (`ok: true`, 0 lint errors, 0 runtime errors, 0 layout errors, 0 contrast errors, 63/63 contrast checks passed).
- `film_silent` info/warning: expected because no local audio/music model (`BGM`) is installed; the video is designed with large, high-contrast Portuguese titles (>= 28 px) to work cleanly muted on WhatsApp/Reels, and an `<audio>` bed can be dropped into `index.html` later.

## Visual Inspection (`review-beats.jpg` & `review-phone.jpg`)
- All 6 scenes stay inside the universal 9:16 safe zone (`x: 120..780`, `y: 320..1240`) with crisp `Bricolage Grotesque`, `DM Sans`, and `JetBrains Mono` typography.
- Real captured photos (`bolo-caseiro.jpg`, `empado.jpg`) render cleanly in the WhatsApp preview and the Sorteiaê prize card.
- Fixed two visual polish items after inspecting the beat sheet:
  1. Swapped the WhatsApp link preview image from `og-image.jpg` to `bolo-caseiro.jpg` for stronger visual appeal.
  2. Added an intentional line break in the final URL box in `s06-cta.html` and started `#s06-ticket` at `opacity: 0.35` so frame `31.3s` is never blank.
