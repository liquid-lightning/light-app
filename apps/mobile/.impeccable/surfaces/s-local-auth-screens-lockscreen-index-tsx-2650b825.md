---
version: 1
slug: "s-local-auth-screens-lockscreen-index-tsx-2650b825"
primary_target: "src/app-screens/local-auth/screens/Lockscreen/index.tsx"
related_targets: ["src/common/LocalAuthForm/index.tsx","src/common/LocalAuthForm/components/PasscodeStep.tsx","src/common/LocalAuthForm/components/BiometricStep.tsx"]
---

# Lockscreen (local auth)

Scope: `/lockscreen` and the local auth form it shares with the Confirm sheet in Settings (`LocalAuthForm`). Mode: Operate. Audience: the owner, every time the app opens or wakes. Job: unlock in one step (Face ID or four digits), and say plainly what a lockout means.

Constraints: 4-digit passcode; 5 tries per cycle, then 1, 2, 3 minute lockouts, then a permanent lock that only a reset ends. Biometrics, when enabled, prompt at once. The reset link is on the lockscreen only, not in the Confirm sheet. The app follows the system theme.

## Direction contract

- **THESIS:** One page that never changes layout: the title at the top, the pressed state sitting on the pad, the pad. A lockout does not open a new screen; the wells give way to a countdown pressed into the page and the pad rests. Refuses the category default of an icon badge over a centered "Welcome Back" and a separate lockout card.
- **OWN-WORLD:** The Set passcode world: Ground page, Geist Medium title 28/34, Muted hint, 26px pressed wells with ink, 30/36 regular pad digits, the biometric key in Current Blue left of zero, the reset link in Muted under the pad.
- **STORY:** Face ID opens over the pad; if it fails or is dismissed, the user types four digits. A wrong entry shakes red and the tries left show in Muted. After five, "Too many tries": a pressed countdown replaces the wells until the next try, the note says each wrong try makes the next wait longer; after the last cycle, only Reset app (soft danger) is left.
- **FIRST VIEWPORT:** No header. "Welcome back" (or the action, in the Confirm sheet) and the hint at the top-left; at the bottom the pad, with its top row the state: the one-line note, then the four wells 16px above the keys; "Forgot passcode? Reset app" under the pad.
- **FORM:** "Count pressed in" (position 7 of the ordered list, dealt as card 2), with "Same page" (position 1, card 3) as its normal state; the owner took both. seed:3aea0d56508aaa06
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Biometrics only ("One key", the owner's pick): where the pad would be, one 120px key pressed into the page with the method's glyph, its action ("Unlock with <method>") under it; the key is the only control (the prompt also opens by itself), the failure note on its line above it, the reset link under. Permanent lock ("Way back", the owner's pick): "App locked", a hint that the way back takes the recovery phrase, the three steps in order (reset the app, restore with the 12 or 24 words, set a new passcode) between hairlines, "The funds stay on-chain", and a soft danger Reset app button at the shared bottom line.

Reset app (the owner's pick, a sheet like the Confirm sheet): one name everywhere ("Reset app" on the link, the title "Reset app?", and the action), "this phone", the title in the onboarding headline type, the field labelled "Type RESET to confirm" with no repeated placeholder and the keyboard up on open, one full-width soft danger "Reset app" pill; a swipe down is the way back (blocked while the reset runs). The same sheet serves Settings and the session gate.
