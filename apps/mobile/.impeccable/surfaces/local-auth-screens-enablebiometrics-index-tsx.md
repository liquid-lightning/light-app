---
version: 1
slug: "local-auth-screens-enablebiometrics-index-tsx"
primary_target: "src/app-screens/local-auth/screens/EnableBiometrics/index.tsx"
related_targets: ["src/common/LocalAuthForm/BiometricKey.tsx","src/common/LocalAuthForm/components/BiometricStep.tsx"]
---

# Enable biometrics (local auth)

Scope: `/enable-biometrics`, the biometric setup. On first run it follows the recovery phrase when the phone has Face ID, Touch ID or Iris enrolled; from Settings it adds biometrics to a passcode. Mode: Operate. Audience: a new user right after the recovery phrase, or a user in Settings. Job: turn on the phone's biometric method, or take a passcode instead.

Constraints: the method's name and glyph come from the phone (Face ID, Touch ID, Iris Scan). On first run the only alternative is a passcode; from Settings the setup can be cancelled. Backing out of the system prompt is not a failure. The app follows the system theme, as onboarding.

## Direction contract

- **THESIS:** The setup is the first unlock's rehearsal: the same round key pressed into the page, in the same place, that the lockscreen shows when biometrics are the only method. A press on it turns the method on. Refuses the category default of an icon badge, a centered "Enable Face ID", a card of selling points and a blue button.
- **OWN-WORLD:** The lockscreen world: Ground page, Geist Medium title 28/34 top-left, Muted hint, the 120px key blind-debossed into the page and lit from the top-left with the method's glyph in Foreground, its action under it, a Muted link under that.
- **STORY:** The user reads "Use Face ID" and what it does, presses the key, passes the system prompt, and the wallet opens. A failure says so on the line above the key; backing out leaves the page as it was.
- **FIRST VIEWPORT:** No header. "Use <method>" and "<method> opens the wallet and confirms sensitive actions on this phone." at the top-left; at the bottom the note line, the key with "Turn on <method>" under it, and "Use a passcode instead" (first run) or "Cancel" (from Settings).
- **FORM:** "Same key as the lockscreen" (option A of three, the owner's pick over "Facts" and "Choice"), in the Lockscreen's world (seed:3aea0d56508aaa06). seed: none (pinned): the owner picked "Same key as the lockscreen" (A).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
