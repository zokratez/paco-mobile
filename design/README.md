# PACO — Design Source of Truth (locked)

These two files ARE the spec for the native Home + Goal Pill. Build to them exactly.
Do NOT reinterpret from descriptions — open these files and match them.

## Files
- `paco-hero-pill.html` — Home screen: hero goal pill (compact) + dimension tiles (Dieta, Pasos, Péptidos, Peso, Bukowski) + PERIÓDICOS row. Slim floating pill with safe-area clamp.
- `paco-goal-pill.html` — Goal pill effects reference: frosted-glass see-through, circumference gleam, surface glow, status states.

## Locked design (must match)
- **Wordmark `paco`** = the LOGO ASSET (image/SVG at /assets/paco-logo.svg). NEVER a font. (Add the asset to the repo.)
- **Goal pill** — black FROSTED GLASS (translucent + backdrop blur, background shows through as it moves), thin lit rim. Two sizes: hero (home) and slim (every other screen). Slim = compact width, low height.
- **Circumference gleam** — a light point travels the full BORDER, slow (~9–13s), STAGGERED so only 1–2 elements gleam at once, never all together. On pill + tiles.
- **Surface glow** — soft glow on top of pill/tiles, rises on hover/press.
- **Status glyph** — ALERT-ONLY. Calm by default; colored glyph (green ✓ / amber ! / red ↑) only lights when there's something to act on.
- **Pill is always present, freely draggable**, position persisted, CLAMPED out of status bar / home-indicator / screen edges.
- **Palette** — warm near-black (#0D0A09), warm-white ink, muted tan, status green/amber/red. **Sans-serif everywhere** except the logo asset.
- **Dimension tiles** — goal-driven, each with status dot + a recommendation/alert line. Draggable to reorder.

## Acceptance
The built Home must be visually indistinguishable from `paco-hero-pill.html`. Screenshot the build next to the file and confirm match. App must launch with no crash.
