# PACO — EXACT render values (match by the numbers, not by eye)

Every value below is extracted directly from the approved render design/paco-hero-pill.html.
This is the literal math of the render. Build to these numbers. No approximation, no "close enough."

## PALETTE (use these hex/rgba exactly)
bg            #0D0A09
ink (text)    #E9E1D6
muted (labels)#9A8F7E
tan (accent)  #C99B6A
green         #76A45F     glow rgba(118,164,95,.5)
amber         #D49E4C     glow rgba(212,158,76,.5)
red           #C25E4C     glow rgba(194,94,76,.5)
hairline rim  rgba(247,235,218,0.13)

## 1. THE GLEAM (traveling border light) — the #1 missing thing
Conic gradient masked to the border ring, rotating. Exact gradient:
conic-gradient(from 0deg, transparent 0deg, transparent 300deg, rgba(255,249,236,0.85) 342deg, rgba(255,249,236,0.2) 352deg, transparent 360deg)
Rotation timing (the stagger makes it feel alive — only 1–2 lit at once):
hero pill : 13s linear infinite
tile 1    : 9s  linear infinite
tile 2    : 11s linear infinite, delay 3.4s
tile 3    : 12s linear infinite, delay 6.1s
RN/Skia: <Canvas> absoluteFill, z-ordered ABOVE the fill. <RoundedRect x=0.5 y=0.5 width=W-1 height=H-1 r=R style="stroke" strokeWidth=1.2> with <SweepGradient c={vec(W/2,H/2)} colors=['transparent','transparent','rgba(255,249,236,0.85)','rgba(255,249,236,0.2)','transparent'] positions=[0,0.833,0.95,0.978,1] transform=[{rotate: angle}]>. angle = useSharedValue(0) → withRepeat(withTiming(2*PI, {duration, easing: Easing.linear}), -1). Durations: hero 13000, tiles 9000 / 11000(delay 3400) / 12000(delay 6100).

## 2. THE GLASS — why the build reads as a flat rectangle
Blur alone is invisible on near-black. Build glass from 5 stacked layers, in order.
HERO PILL:
1. fill          rgba(8,6,5,0.5)
2. backdrop blur blur(18px) saturate(1.15)  → expo-blur BlurView BEHIND fill, tint dark
3. border        1px solid rgba(247,235,218,0.18)
4. inset top     inset 0 1px 0 rgba(255,255,255,0.08); outer rim 0 0 0 0.5px rgba(255,255,255,0.05); drop shadow 0 14px 34px rgba(0,0,0,0.5)
5. top highlight radial-gradient(120% 90% at 50% 0%, rgba(255,247,233,0.06), transparent 66%) @ opacity 0.6  ← this is what makes it LOOK like glass
SLIM PILL:
fill rgba(8,6,5,0.46); blur(16px) saturate(1.15); border 1px rgba(247,235,218,0.2); drop shadow 0 12px 30px rgba(0,0,0,0.5) + same inset top + outer rim; top highlight radial-gradient(140% 95% at 50% 0%, rgba(255,247,233,0.07), transparent 70%) @ opacity 0.55; press lift scale(1.03)
TILES (.lux):
fill #000000; border 1px solid rgba(247,235,218,0.13) (neutral hairline, NEVER status-colored); inset top inset 0 1px 0 rgba(255,255,255,0.05); top highlight radial-gradient(120% 80% at 50% 0%, rgba(255,247,233,0.05), transparent 70%) @ opacity 0.5; + the gleam on each tile, staggered. The radial top-highlight is NOT optional — it sells the glass.

## 3. STATUS — alert-only, the glow lives here
Small dot (7px) on tiles; large ring (44px) on hero. Glyph + glow only when status active.
dot (7px): fill <status color> + box-shadow 0 0 7px <status glow>
hero ring (44px) green: color #76A45F, background rgba(118,164,95,0.18), border 1px rgba(118,164,95,0.55), glow 0 0 16px rgba(118,164,95,0.34)
(amber 212,158,76 / red 194,94,76 — same structure)

## 4. GLOW ON PRESS
Top-highlight overlay (layer 5) animates opacity up on press: tiles 0.5→up, hero 0.6→up (transition 0.4s). RN: animate radial overlay opacity on pressIn (Reanimated), pressOut returns it.

## 5. TYPOGRAPHY
section header  11px / weight 700 / letter-spacing 2px   / uppercase / #9A8F7E
tile name       9.5px / weight 700 / letter-spacing 1.4px / uppercase / #9A8F7E
hero label      10px / weight 700 / letter-spacing 2.4px  / uppercase / #9A8F7E
wordmark dot    7px circle, #C99B6A
Sans-serif throughout (SF / system). Wordmark = logo ASSET, never a font.

## ACCEPTANCE — the gate that can't be faked
1. Build the screen.
2. Screen-record it (5s). A still cannot show the gleam traveling or the press-glow — do NOT submit a still.
3. Put the recording next to design/paco-hero-pill.html open in a browser. Compare: gleam travels the full rim slow + staggered (1–2 lit at once); pill reads as lit glass (top highlight visible) not flat; press a tile/pill → glow rises; pill drags and stays where dropped.
4. If any of the four is missing in the recording, fix it before reporting. "Library installed" is not "effect rendering."
