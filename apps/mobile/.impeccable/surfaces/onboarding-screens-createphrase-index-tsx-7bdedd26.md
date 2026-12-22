---
version: 1
slug: "onboarding-screens-createphrase-index-tsx-7bdedd26"
primary_target: "src/app-screens/onboarding/screens/CreatePhrase/index.tsx"
related_targets: ["src/common/RecoveryPhrase/PhraseWordGrid.tsx","src/app-screens/onboarding/components/OnboardingPage.tsx"]
---

# Create phrase (onboarding)

Scope: `/onboarding/create`, the second screen of a new wallet. Mode: Operate. Audience: a new user who just tapped Create wallet and must write down 12 words. Job: show the phrase privately, get it written down, and hand off to Confirm.

Constraints: Create makes 12 words only (128-bit). Behavior stays: screen capture blocked; words hidden until shown; I saved the phrase is off until this phrase was shown once; copy clears the clipboard after a minute; New phrase replaces the words and hides them. Copy and New phrase are quiet secondary actions (owner's call). The shared grid also serves Settings → Recovery phrase, which can hold 24 words. The onboarding stack follows the system theme (owner's call after Intro's deboss, commit c46621a): paper by day, black card at night.

## Direction contract

- **THESIS:** The words are the only object on the screen, behind a veil the user lifts on purpose. Refuses the category default of an amber warning box over a dotted grid with equal-weight buttons.
- **OWN-WORLD:** Intro's world in the system theme: Ground page, Geist Medium headline 28/34, Foreground text, one Foreground pill action (ink-black by day, white at night); word tiles on Surface with 14px radius and a hairline ring; hidden words as identical soft bars (nothing rendered to read through).
- **STORY:** The user reads the title and the two-sentence warning (the second in Foreground), taps Show phrase in the veil, writes the 12 words, and taps I saved the phrase.
- **FIRST VIEWPORT:** Native back button, Geist title, muted warning with the stressed sentence, a 2 × 6 tile grid with a centered Foreground Show phrase pill and the privacy note over the dimmed tiles; at the bottom the hint, a quiet row (Hide when shown · Copy · New phrase), and the 56px Foreground pill.
- **FORM:** "Tiles with a veil", position 2 of the ordered list, dealt as card 3. seed:7ca11a7fbf1d2dcc
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
