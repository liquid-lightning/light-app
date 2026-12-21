---
version: 1
slug: "src-app-screens-onboarding-screens-intro-index-tsx"
primary_target: "src/app-screens/onboarding/screens/Intro/index.tsx"
related_targets: []
---

# Intro (onboarding)

Scope: the first screen of a new install (`/onboarding`). Mode: Persuade. Audience: a new user deciding to create or import a wallet. Job: make the offer clear (your own Lightning node, payments in about a second, keys stay on this phone) and start Create or Import.

Constraints: little text; no crypto hype (neon, coins, glow effects), no decorative 3D or particle scenes, no tutorial slides. Copy stays: name "Liqht App", tagline "A full core Lightning node in your pocket.", actions "Create wallet" / "Import wallet". Intro is always a night scene (dark theme) in both appearances.

## Direction contract

- **THESIS:** One soft bolt of light rising out of black; the screen says "fast" through light, not through effects. Refuses the category default of a logo splash plus a feature carousel.
- **OWN-WORLD:** Near-black ground, a single Current Blue bolt that fades in from black at the top and is brightest at the bottom, one faint floor glow. Geist (Medium, SemiBold) for brand type; snow text; one white pill action.
- **STORY:** The user reads the wordmark and one sentence, sees the light, taps Create wallet (or Import wallet) and continues to the phrase.
- **FIRST VIEWPORT:** Wordmark LIQHT APP (13px SemiBold, 4px tracking, uppercase) at the top-left under the status bar; the tagline as the headline (Geist Medium 28/34) 56px below; the bolt leans in from the right from mid-screen and leaves through the bottom edge; Create wallet as a 56px white pill and Import wallet as a ghost text button at the bottom, 24px side margins.
- **FORM:** Catalog challenger "cyclorama dawn" (stagecraft-theater-lighting-cyclorama-dawn) steered by the user: first light → light under the buttons → light shaped as a large bolt → restrained (sketch R2). seed:5f5df5a160a10894
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Motion: the light fades in once (2.3s, exponential ease-out) when Intro opens and then stays still; drawn as a TypeGPU scene that stops drawing at rest. Reduce Motion shows it in place.
