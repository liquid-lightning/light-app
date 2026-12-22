---
version: 1
slug: "src-app-screens-onboarding-screens-intro-index-tsx"
primary_target: "src/app-screens/onboarding/screens/Intro/index.tsx"
related_targets: []
---

# Intro (onboarding)

Scope: the first screen of a new install (`/onboarding`). Mode: Persuade. Audience: a new user deciding to create or import a wallet. Job: make the offer clear (your own Lightning node, payments in about a second, keys stay on this phone) and start Create or Import.

Constraints: little text; no crypto hype (neon, coins, glow effects), no decorative 3D or particle scenes, no tutorial slides. Copy stays: name "Liqht App", tagline "A full core Lightning node in your pocket.", actions "Create wallet" / "Import wallet". Intro follows the app theme: the bolt is pressed into paper by day and into black card at night (The Deboss Rule). One foil in the bolt's lower stem, requested by the owner: a gradient from Current Blue to a Spark tip; no glow.

## Direction contract

- **THESIS:** One bolt blind-debossed into the page, like premium stationery; the screen says "fast" and "quality" through restraint, not through effects. Refuses the category default of a logo splash plus a feature carousel.
- **OWN-WORLD:** A single bolt pressed into the page, lit from the top-left, rising out of the surface at the top and deepest at the bottom, with a foil in its lower stem running from Current Blue to a Spark gold tip where it leaves the screen. Day: paper, ink text, one ink-black pill. Night: black card, snow text, one white pill. Geist (Medium, SemiBold) for brand type.
- **STORY:** The user reads the wordmark and one sentence, sees the pressed bolt, taps Create wallet (or Import wallet) and continues to the phrase.
- **FIRST VIEWPORT:** Wordmark LIQHT APP (13px SemiBold, 4px tracking, uppercase) at the top-left under the status bar; the tagline as the headline (Geist Medium 28/34) 56px below; the bolt leans in from the right from mid-screen and leaves through the bottom edge, set right of the actions so its foil tip clears the Import wallet label and its right arm is cut by the screen's right edge; Create wallet as a 56px foreground pill (ink-black by day, white at night) and Import wallet as a ghost text button at the bottom, 24px side margins.
- **FORM:** Catalog challenger "cyclorama dawn" (stagecraft-theater-lighting-cyclorama-dawn) steered by the user: first light → light under the buttons → light shaped as a large bolt → restrained (sketch R2). seed:5f5df5a160a10894
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Motion: the press fades in once (2.3s, exponential ease-out, the view's opacity) when Intro opens and then stays still; the TypeGPU scene draws it once. Reduce Motion shows it in place.
