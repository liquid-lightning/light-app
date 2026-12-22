---
name: Liqht App
description: A full core Lightning node in your pocket.
colors:
  current-blue: "oklch(0.6204 0.195 253.83)"
  snow: "oklch(0.9911 0 0)"
  eclipse: "oklch(0.2103 0.0059 285.89)"
  ground-day: "oklch(0.9702 0 0)"
  ground-night: "oklch(0.12 0.005 285.823)"
  surface-day: "oklch(1 0 0)"
  surface-raised-day: "oklch(0.9524 0.0013 286.37)"
  surface-raised-night: "oklch(0.257 0.0037 286.14)"
  muted-day: "oklch(0.5517 0.0138 285.94)"
  muted-night: "oklch(0.705 0.015 286.067)"
  control-day: "oklch(0.94 0.001 286.375)"
  control-night: "oklch(0.274 0.006 286.033)"
  segment-night: "oklch(0.3964 0.01 285.93)"
  hairline-day: "oklch(0.90 0.004 286.32)"
  hairline-night: "oklch(0.28 0.006 286.033)"
  separator-day: "oklch(0.74 0.004 286.32)"
  separator-night: "oklch(0.40 0.006 286.033)"
  settled-green: "oklch(0.7329 0.1935 150.81)"
  pending-amber-day: "oklch(0.7819 0.1585 72.33)"
  pending-amber-night: "oklch(0.8203 0.1388 76.34)"
  alarm-red-day: "oklch(0.6532 0.2328 25.74)"
  alarm-red-night: "oklch(0.594 0.1967 24.63)"
  spark-day: "oklch(0.82 0.16 92)"
  spark-night: "oklch(0.89 0.17 95)"
typography:
  title-display:
    fontFamily: "Geist-Medium"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: "34px"
    letterSpacing: "-0.7px"
  countdown:
    fontFamily: "Geist-SemiBold"
    fontSize: "80px"
    fontWeight: 600
  display-large:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "57px"
    fontWeight: 400
    lineHeight: "64px"
    letterSpacing: "-0.25px"
  display-small:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "36px"
    fontWeight: 400
    lineHeight: "44px"
    letterSpacing: "0px"
  headline-medium:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "28px"
    fontWeight: 400
    lineHeight: "36px"
    letterSpacing: "0px"
  headline-small:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "24px"
    fontWeight: 400
    lineHeight: "32px"
    letterSpacing: "0px"
  title-large:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: "28px"
    letterSpacing: "0px"
  title-medium:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: "24px"
    letterSpacing: "0.15px"
  title-small:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: "20px"
    letterSpacing: "0.1px"
  body-medium:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
    letterSpacing: "0.25px"
  body-small:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
    letterSpacing: "0.4px"
  num-pad-digit:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "30px"
    fontWeight: 400
    lineHeight: "36px"
  caption2:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
  overline2:
    fontFamily: "System (SF Pro on iOS, Roboto on Android)"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: "16px"
    letterSpacing: "0.1em"
rounded:
  xs: "2px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  field: "14px"
  2xl: "16px"
  3xl: "24px"
  4xl: "32px"
  full: "9999px"
spacing:
  tight: "4px"
  inline: "8px"
  group: "12px"
  page-inset: "16px"
  row: "16px"
  section: "24px"
components:
  button-primary:
    backgroundColor: "{colors.current-blue}"
    textColor: "{colors.snow}"
    typography: "{typography.title-medium}"
    rounded: "{rounded.3xl}"
    height: "48px"
    padding: "0 16px"
  button-primary-small:
    backgroundColor: "{colors.current-blue}"
    textColor: "{colors.snow}"
    typography: "{typography.title-small}"
    rounded: "{rounded.3xl}"
    height: "40px"
    padding: "0 14px"
  button-foreground:
    backgroundColor: "{colors.eclipse}"
    textColor: "{colors.snow}"
    rounded: "{rounded.4xl}"
    height: "56px"
    padding: "0 20px"
  button-danger-soft:
    textColor: "{colors.alarm-red-day}"
    rounded: "{rounded.4xl}"
    height: "56px"
    padding: "0 20px"
  button-tertiary:
    backgroundColor: "{colors.control-day}"
    textColor: "{colors.eclipse}"
    typography: "{typography.title-medium}"
    rounded: "{rounded.3xl}"
    height: "48px"
    padding: "0 16px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.eclipse}"
    typography: "{typography.title-medium}"
    rounded: "{rounded.3xl}"
    height: "48px"
    padding: "0 16px"
  button-danger:
    backgroundColor: "{colors.alarm-red-day}"
    textColor: "{colors.snow}"
    typography: "{typography.title-medium}"
    rounded: "{rounded.3xl}"
    height: "48px"
    padding: "0 16px"
  input:
    backgroundColor: "{colors.surface-day}"
    textColor: "{colors.eclipse}"
    rounded: "{rounded.field}"
    height: "48px"
    padding: "0 12px"
  card:
    backgroundColor: "{colors.surface-day}"
    rounded: "{rounded.3xl}"
    padding: "16px"
  list-row:
    textColor: "{colors.eclipse}"
    typography: "{typography.title-medium}"
    padding: "16px"
  section-header:
    textColor: "{colors.muted-day}"
    typography: "{typography.overline2}"
  chip-soft-small:
    typography: "{typography.caption2}"
    rounded: "{rounded.xl}"
    padding: "2px 8px"
  tab-track:
    rounded: "{rounded.3xl}"
    padding: "3px"
  tab-indicator:
    backgroundColor: "{colors.surface-day}"
    rounded: "{rounded.3xl}"
  num-pad-key:
    typography: "{typography.num-pad-digit}"
    rounded: "{rounded.xl}"
    height: "75px"
  passcode-well:
    rounded: "{rounded.full}"
    size: "26px"
  biometric-key:
    rounded: "{rounded.full}"
    size: "120px"
---

# Design System: Liqht App

## Overview

**Creative North Star: "The Quiet Instrument"**

The app is a calm, precise tool for moving money. The balance, the next action, and the state of a payment come first. The mechanism behind them (channels, node wallets, UTXOs) stays a step away. The surfaces are soft, rounded, and quiet. They do not compete with the numbers. One blue accent, Current Blue, marks what the user can act on. Everything else is neutral zinc in two tonal layers.

This file records the incumbent system: heroui-native 1.1.2 defaults, themed through uniwind, with a base radius of 8px. It is the starting point of the redesign, not its final look. Each change to a token or component here needs approval and is recorded in this file. Screen-level layout lives in the surface briefs, not here.

Both appearances ship. The app follows the system setting ("Appearance: System"). The same role tokens resolve to day and night values. The app map captures show night only, so day values need their own review.

**Key Characteristics:**
- Neutral zinc ground with one saturated accent (Current Blue).
- Large continuous-curve radii: 24px containers, 14px fields, pill controls.
- Flat tonal layering. Night mode separates layers with a hairline ring, not with shadows.
- System font in two weights (regular for numbers and headlines, medium for titles and labels); Geist for the onboarding and local auth titles and the lockout countdown.
- Soft status chips (15% tint) carry state: running, pending, failed.
- Native chrome: system tab bar, native stack headers, native sheets and menus.

## Colors

A restrained palette: tinted zinc neutrals in two tonal layers, one blue accent, one decorative yellow, and three status hues.

### Primary
- **Current Blue** (oklch(0.6204 0.195 253.83), ≈ #0485F7): the same value in day and night. Primary buttons, the selected tab bar icon, the focus outline, selected switch tracks, the text cursor, and the prefix icons of Settings rows (`text-accent`, 15 files). Its soft form fills avatar initials and soft chips; a 10% tint fills icon badges.

### Neutral
- **Eclipse** (oklch(0.2103 0.0059 285.89), ≈ #18181B): day text; night surface and overlay.
- **Snow** (oklch(0.9911 0 0), ≈ #FCFCFC): night text; text on Current Blue and on Alarm Red.
- **Ground** (day oklch(0.9702 0 0), ≈ #F5F5F5 · night oklch(0.12 0.005 285.823), ≈ #060607): the page background behind everything.
- **Surface** (day pure white · night Eclipse): cards, list groups, alerts, fields, sheets, dialogs, menus, toasts.
- **Raised Surface** (day oklch(0.9524 0.0013 286.37) · night oklch(0.257 0.0037 286.14)): the secondary surface level, without a shadow.
- **Control** (day oklch(0.94 0.001 286.375) · night oklch(0.274 0.006 286.033)): tertiary and secondary button fills, avatar fills, pressed menu items.
- **Segment** (day white · night oklch(0.3964 0.01 285.93)): the selected pill in a tab track.
- **Muted** (day oklch(0.5517 0.0138 285.94), ≈ #71717A · night oklch(0.705 0.015 286.067), ≈ #9F9FA9): descriptions, secondary values, timestamps, section headers, placeholders. This is the most used text class (69 files).
- **Hairline** (day oklch(0.90 0.004 286.32) · night oklch(0.28 0.006 286.033)): outline button borders and tab track borders.
- **Separator** (day oklch(0.74 0.004 286.32) · night oklch(0.40 0.006 286.033)): hairline rules between list rows.
- **Fill** (foreground at 4.5% day, 9% night): translucent inset for tab tracks and secondary fields. It keeps the same step on Ground and on Surface.

### Decorative
- **Spark** (day oklch(0.82 0.16 92), ≈ #E9C025 · night oklch(0.89 0.17 95), ≈ #FED835; `--spark`, `bg-spark`): lightning yellow. Decoration only, as foil: the stamped tip of the Intro bolt where it leaves the screen. Never text, buttons, focus, links, or status.

### Status
- **Settled Green** (oklch(0.7329 0.1935 150.81), ≈ #17C964): node running, channel active, payment paid, selected account check.
- **Pending Amber** (day oklch(0.7819 0.1585 72.33) · night oklch(0.8203 0.1388 76.34)): connecting, opening, pending, routing, background-payment notes.
- **Alarm Red** (day oklch(0.6532 0.2328 25.74) · night oklch(0.594 0.1967 24.63)): offline, failed, danger zone, destructive buttons, invalid fields.

### Named Rules
**The Role Token Rule.** Color comes only from role tokens (`bg-surface`, `text-muted`, `bg-accent`, `*-soft`), so day and night resolve by themselves. Raw color values exist in two places only: the QR code (#000000 on #ffffff, for scanner contrast) and the Android fallback tint of `UiBlurCard`. The Intro bolt, the passcode wells, the biometric key, and the lockout countdown shade with black and white over the page background, and the bolt's foil takes Current Blue and Spark from their tokens.

**The Spark Rule.** Spark is foil, never a control or a state. Pending Amber sits close to it, so Spark on a chip, badge, or text would read as a warning.

**The Deboss Rule.** Decoration is pressed into the page, not drawn on it: a blind deboss with no color of its own, lit from the top-left, so the walls facing the light catch it and the others fall into shadow. On paper (day) the shadow side carries the shape. On black card (night) shadows vanish, so lit edges and a faint sheen on the pressed floor carry it, with an edge a little sharper than on paper. A floor clearly lighter than the page, or a hard edge, reads as a raised piece, not a press. Foil is the only color in a pressed shape: one foil, its color running from Current Blue to a Spark tip. The passcode wells and the biometric key are the pressed controls: 26px wells, 16px apart, with a floor a shade off the surface so they stay closed on the page and on a white sheet. Each digit lays a 20px drop of ink on the floor, under the walls' shadow and light (Foreground; Alarm Red and one sideways shake for a wrong entry). A lockout's countdown is pressed the same way, where the wells were: 80px Geist SemiBold figures in fixed cells, `m:ss`, a shallow press with a floor a shade below the page. The biometric key is one 120px round well, its 44px biometric icon in Foreground and its action under it; a press sinks it deeper.

**The Soft Status Rule.** A state shows as a small soft chip (status color at 15% behind status-tinted text), with a spinner while the state is still changing. Full-strength status fills are for the destructive button only.

## Typography

**Display / Body / Label Fonts:** The system face (SF Pro on iOS, Roboto on Android), for every `UiText` role. `global.css` declares Chakra Petch SemiBold (`--font-sans`, display to title roles) and Inter (`--font-serif` and `--font-mono`, body to label roles), but those files are not bundled, so the system face renders for them. Amounts and identifiers use the `font-mono` class, which also renders as the system face today.

**Geist** is the one bundled face (`--font-display` Geist-Medium, `--font-display-semibold` Geist-SemiBold, files in `assets/fonts`). It is used in onboarding and local auth only: page and sheet titles (`title-display`, `font-display`), and the lockout countdown (`countdown`, Geist SemiBold). Number pad digits stay in the system face.

The scale follows Material 3 role names in `UiText`. Headlines and amounts are regular weight; titles, labels, and buttons are medium. Body text carries positive tracking (0.25–0.5px).

### Hierarchy
- **Title Display** (Geist Medium, 28/34, -0.7px): the title of every onboarding and local auth page, and of the Reset app sheet.
- **Display** (regular, 57/64 large, 36/44 small): the app name on the Intro screen and the faucet amount. Rare.
- **Headline** (regular, 28/36 medium, 24/32 small): screen-level amounts (the asset card balance at 28, detail screens at 24) and page headings. headline-small is the third most used role.
- **Title** (medium, 22/28 large, 16/24 medium, 14/20 small): sheet and card titles (16), activity amounts (14), stack header titles (16).
- **Body** (regular, 14/20 medium, 12/16 small): body-medium is the most used role (42 files), usually in Muted. body-small carries timestamps and fine print.
- **Label** (medium, 12/16 `caption2`; bold uppercase 12/16 with wide tracking `overline2`): chip text and captions; `overline2` in Muted for list section headers ("WALLET", "ACCOUNTS").

### Named Rules
**The Two Weights Rule.** Numbers and headings are regular; things the user reads as a control or label are medium. Bold appears only in uppercase section headers. Geist titles (medium) and the Geist countdown (semibold) are the exception, in onboarding and local auth only.

## Layout

A single phone column. `useAppPaddings` gives a 16px side inset and the safe-area insets top and bottom. `UiPage` (50 screens) stacks sections with a 24px gap and footers with a 12px gap, on a 16px content inset. Inside sections, gaps are 12px (the most common), 8px, 4px, and 16px. Explicit padding classes are rare (22 files): spacing comes from component defaults (16px card and row padding). The asset carousel runs edge to edge with a -16px margin. No breakpoints: iPad runs the phone layout. In onboarding and local auth only, content and actions sit in a centered column capped at 440pt (`readable-column` in `global.css`, the width of the widest iPhone, so phones never see the cap); Home and Settings do not use it.

### Named Rules
**The Component Spacing Rule.** Spacing comes from `UiPage` and the heroui-native component defaults, not from per-screen padding classes.

## Elevation & Depth

Flat tonal layering. Depth comes from the step between Ground and Surface. In day mode, surfaces carry a faint ring and a 1–2px ambient shadow. In night mode, the same token becomes a 1px white ring at 14% over a dark 1px shadow, which reads as a hairline edge, not a lift. Overlays (sheets, dialogs, menus, toasts) use the overlay shadow: three soft ambient layers in day mode, and a 1px inner white edge at 20% in night mode. The backdrop behind dialogs is black at 20%. `UiBlurCard` is the only material: a system chrome blur on iOS and a 6% white tint on Android.

**Shadow Vocabulary**
- **surface** (day `0 0 0 1px rgba(0,0,0,0.04), 0 1px 2px 0 rgba(0,0,0,0.04)` · night `0 0 0 1px rgba(255,255,255,0.14), 0 1px 2px 0 rgba(0,0,0,0.4)`): cards, list groups, alerts.
- **field** (same values as surface): primary inputs on iOS; Android uses elevation 1.
- **overlay** (day `0 2px 8px 0 rgba(0,0,0,0.02), 0 -6px 12px 0 rgba(0,0,0,0.01), 0 14px 28px 0 rgba(0,0,0,0.03)` · night `inset 0 0 1px 0 rgba(255,255,255,0.2)`): dialogs, menus, toasts.

### Named Rules
**The Hairline Ring Rule.** In night mode, a container separates from the Ground by its tonal step and a 1px light ring, never by a drop shadow.

## Shapes

Large continuous-curve ("squircle") corners on every container and control (`borderCurve: 'continuous'`). The radius scale derives from an 8px base: 2, 4, 6, 8, 12, 14 (fields), 16, 24, 32. Containers (cards, list groups, alerts, dialogs, menus, toasts, tab tracks) use 24px. Fields use 14px. Buttons are pills (24px at 40–48px height, 32px at 56px). Menu items use 16px, chips 12–24px by size, num pad keys 12px, avatars a full circle. Borders are rare: fields have none by default, and only the outline button and the secondary tab style draw a 1px Hairline.

### Named Rules
**The Nested Radius Rule.** A container is 24px, a field inside it is 14px, and a control is a pill. No square corners anywhere.

## Components

### Buttons
Pill-shaped, medium-weight labels, with a slight press scale.
- **Sizes:** sm 40px high (14px side padding, 6px gap, 14/20 label), md 48px (16px, 8px gap, 16/24 label, the default), lg 56px (20px, 10px gap, 18/28 label, 32px radius). Icon-only buttons are square.
- **Variants:** primary (Current Blue fill, Snow label), secondary (Control fill, accent-tinted label), tertiary (Control fill, foreground label), outline (transparent with a 1px Hairline), ghost (transparent), danger (Alarm Red fill, Snow label), danger-soft (Alarm Red at 15%).
- **Foreground (`UiButtonForeground`):** the primary action of onboarding and local auth, at lg: a Foreground pill with a Background label, so it inverts with the theme (ink-black by day, white at night). Disabled, it turns a solid Muted fill instead of going translucent. Each of these screens has one such pill; Current Blue primary stays for the rest of the app.
- **Danger-soft for destructive actions:** Reset app (the Reset app sheet and a permanent lockout) uses danger-soft at lg.
- **Press:** scales to 0.985 (corrected by width) over 300ms ease-out, and a highlight fades in over 200ms.
- **Disabled:** 50% opacity, no touch. **Pending** (`UiSubmittingButton`, `UiButton/pending`): a small spinner in the label color, and the button is disabled.
- **In use:** Send and Receive on Home are a pair of primary md buttons with an 18px Lucide icon, each `flex-1` in an 8px-gap row.

### Chips
Small rounded tags for state. Sizes sm (2px × 8px padding, 12px radius, 12px label), md (4px × 12px, 16px radius, 14px label), lg (6px × 16px, 24px radius, 16px label). Variants: primary (solid), soft (15% tint), secondary (Control fill), tertiary (transparent). In the app, every status chip is sm soft: green for running or active, amber for connecting or opening (with a spinner), neutral for idle or closing, red for offline.

### Cards and List Groups
A Surface with 24px corners, the surface shadow, and 16px padding. Card titles are 18px medium; descriptions are 16px Muted. List groups are the most used component (68 files): a Surface with no padding, rows of 16px padding and a 12px gap, a medium 16px title and a 14px Muted description, separated by hairline Separators. Pressable rows (`UiListGroupPressableItem`) add a scale and ripple press. A section header (`overline2`, uppercase, Muted, 12px below) sits above each group, with an optional action on the right.

### Inputs
Borderless fields, 48px minimum height, 12px side padding, 14px radius, on the Surface color with the field shadow. Focus: an accent outline on iOS, a 1.5px accent border on Android. Invalid: the same in Alarm Red, with a `FieldError` below. Placeholders are Muted. A label sits 6px above the field. Prefix and suffix slots (for example the "sats" unit) sit 12px in from the edge.

### Tabs (segmented control)
A Fill track with 3px padding and 24px radius. The selected pill is the Segment color with a light shadow; labels are 16px medium, Muted when not selected. The pill springs between tabs (stiffness 1200, damping 120). Used for Receive (Confidential / Explicit / Lightning) and Add account (Create / Import).

### Navigation
- **Tab bar:** the system tab bar (`NativeTabs`) with two sections, Home and Settings, and SF Symbols (`house.fill`, `gearshape.fill`). Selected tint is Current Blue; unselected is Muted. On iOS this is the system glass bar.
- **Stack headers:** native headers with no shadow, a minimal back button, and a 16px medium title (`UiStackHeaderTitle`). Onboarding headers are transparent.
- **Header actions:** native toolbar buttons and menus on iOS (round glass buttons); ghost icon-only sm buttons with 20px Lucide icons on Android.
- **Sheets and menus:** heroui `BottomSheet` (native sheet with a grabber, Surface background, 20px content padding). The account and network switchers are menus shown as bottom sheets. Connect a dapp, dapps, and dapp requests are native modals.

### Feedback
- **Alerts:** a row on a Surface (12px padding, 12px gap, 24px radius) with a status icon, a status-colored title, and a Muted description. Used in 33 files for custody notes, background payments, and failures.
- **Toasts:** an Overlay card (24px radius, 16px padding) that springs in from the edge and stacks.
- **Dialogs:** an Overlay card (20px padding, 24px radius) that scales in from 0.96 over 200ms on a 20% black backdrop. Used for danger confirms.
- **Skeletons:** Muted at 30% with a 1.5s shimmer. Text lines 6px radius, buttons as pills.
- **Empty and error regions (`UiEmpty`):** centered, a 40px icon tile, an 18px medium title, a Muted description, and a primary "Try again" button on errors.

### Signature Components
- **Asset card (`AssetSlide`):** a pressable Card in an edge-to-edge carousel with page dots. Header: a small initial avatar (accent-soft), the symbol as the card title, and the asset name in Muted. Body: the balance at headline-medium (28/36, shrinks to fit), then an optional Lightning status chip.
- **Activity row (`ActivityRow`):** a 20px Muted direction icon (arrow or zap), a title with an optional amber "Pending" chip, a one-line description, and on the right the amount (title-small) above the time (body-small, Muted).
- **Status chips (`LightningStatusChip`, `ChannelStateChip`):** sm soft chips, with a spinner while the state is still changing.
- **Num pad (`UiNumPad`):** ghost keys 75px high with a 12px radius, 30/36 regular digits (larger and lighter than a title, as the system passcode pad), 40px between keys and 16px between rows; delete is a 22px backspace icon, shown only once there is a digit to delete (as the system pad). The slot left of zero holds an extra key (biometrics, or Cancel on Set passcode). On the lockscreen and the Confirm sheet the state is the pad's top row: a one-line Muted note, then the wells (or the countdown) 16px above the keys, the pad's own row gap; the title stays at the top.
- **Icon badge (`UiIconBadge`):** an accent or danger icon on a 10% tint tile (12–24px radius by size). Used on the wallet session error.
- **Auth page frame (`LocalAuthForm`, `AuthHeader`):** the title top-left in `title-display`, a Muted body-medium hint 10px below it, and the state on the pad's top row (see Num pad). The page sits in the 440pt `readable-column`.
- **Passcode wells (`PasscodeWells`):** the pressed wells of The Deboss Rule, filled with Foreground ink per digit and Alarm Red ink on a wrong entry or a mismatch, with one sideways shake.
- **Biometric key (`BiometricKey`):** the 120px pressed key of The Deboss Rule with its action under it (body-large, medium). One key serves the lockscreen, the Confirm sheet, and Enable biometrics.
- **Pressed countdown (`PressedTime`):** during a lockout it replaces the wells, in `countdown` figures pressed into the page, announced as a timer.
- **Reset app sheet (`ResetAppSheet`):** one bottom sheet shared by the Lockscreen, Settings, and the wallet session error: a `title-display` title, a field that enables the reset once RESET is typed, and a danger-soft pill.

### Iconography
Lucide icons through `UiLucideIcon`: 20px in list prefixes and header buttons, 18px in buttons and section heads, 16px for inline toggles and chevrons, colored by role classes. SF Symbols appear only in native chrome (tab bar, iOS toolbar). A custom icon font (`app-icons.ttf`, about 90 glyphs) is bundled but not used.

### Motion
Short and functional. The press scale is 0.985 over 300ms; highlights take 200ms. Dialogs enter in 200ms and leave in 150ms. Switch tracks change color in 175ms. Tab pills and switch thumbs use stiff springs. Spinners turn once every ~0.9s. Only the Settings root animates on entry (fade up, staggered by 100ms). No haptics.

## Do's and Don'ts

### Do:
- **Do** take color from role tokens (`bg-surface`, `text-muted`, `bg-accent`, `*-soft`), so day and night stay correct.
- **Do** keep containers at 24px, fields at 14px, and buttons as pills, with continuous corners.
- **Do** build a screen from `UiPage` sections (24px apart) and heroui-native components (`ListGroup`, `Card`, `Alert`, `Button`, `TextField`) before writing custom layout.
- **Do** show state with an sm soft `Chip`, and add a `Spinner` while the state is still changing.
- **Do** put secondary text in Muted body-medium (14/20), and amounts in regular-weight headline or title roles.
- **Do** use `overline2` uppercase Muted headers above list groups.
- **Do** use native chrome: the system tab bar, native stack headers, native sheets and menus.

### Don't:
- **Don't** hard-code colors. The only allowed raw values are the QR code's black on white and the Android blur fallback.
- **Don't** use full-strength status fills for state; Alarm Red fill is for the destructive button only.
- **Don't** add drop shadows to separate layers in night mode; use the tonal step and the hairline ring.
- **Don't** add per-screen padding where `UiPage` and component defaults already give the spacing.
- **Don't** mix icon sets inside app content: Lucide in content, SF Symbols only in native chrome.
- **Don't** rely on `font-sans` or `font-serif` to change the face: the declared Chakra Petch and Inter files are not bundled, so both render as the system face. Geist (`font-display`, `font-display-semibold`) is bundled and belongs to onboarding and local auth titles and the countdown.
