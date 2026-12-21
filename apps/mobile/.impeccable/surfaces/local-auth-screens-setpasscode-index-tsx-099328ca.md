---
version: 1
slug: "local-auth-screens-setpasscode-index-tsx-099328ca"
primary_target: "src/app-screens/local-auth/screens/SetPasscode/index.tsx"
related_targets: ["src/common/LocalAuthForm/PasscodeWells.tsx","src/ui/UiNumPad.tsx"]
---

# Set passcode (local auth)

Scope: `/set-passcode`, the passcode setup. It opens directly: on first run when the phone has no biometrics or the user chose a passcode instead, and from Settings. The Enable passcode screen is gone (owner's call): its one button added a tap and no choice. Mode: Operate. Audience: a new user right after the recovery phrase, or a user in Settings. Job: make a 4-digit passcode, type it again, and open the wallet.

Constraints: 4 digits. Typing it twice is required; a mismatch starts again. Cancel shows only while biometrics already guard the app. The app follows the system theme (paper by day, black card at night), as onboarding. Same title type as the onboarding pages.

## Direction contract

- **THESIS:** The passcode is pressed into the page: two rows of four wells, the new passcode and its repeat, filled with ink as the user types. Refuses the category default of an icon badge over a dot row and a "Continue" button.
- **OWN-WORLD:** The onboarding world: Ground page, Geist Medium title 28/34, Muted reason text; wells blind-debossed into the page and lit from the top-left (shadow in the upper-left wall, light on the lower-right edge); ink in Foreground; Alarm Red ink and a short shake for a mismatch.
- **STORY:** The user reads the title and the reason, types four digits into New passcode, types them again into Repeat it, and the wallet opens. A mismatch turns the repeat red, shakes it, clears both rows, and says to start again.
- **FIRST VIEWPORT:** No header. Title at the top-left, the reason below; the label New passcode (Foreground while active, Muted after) over four 26px wells; Repeat it over four more; the number pad at the bottom, with Cancel left of zero when allowed and a backspace key right of zero.
- **FORM:** "Both rows", position 6 of the ordered list, dealt as card 3. seed:4c5317f30b9430da
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Behavior: the 4th digit moves typing to the repeat row by itself; backspace on an empty repeat row goes back into the new passcode. Keys do nothing while the passcode is stored or a mismatch shows. Reduce Motion: no shake.
