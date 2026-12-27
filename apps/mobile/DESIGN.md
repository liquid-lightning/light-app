---
name: Liqht App
description: A full core Lightning node in your pocket.
colors:
  current-blue: 'oklch(0.6204 0.195 253.83)'
  snow: 'oklch(0.9911 0 0)'
  eclipse: 'oklch(0.2103 0.0059 285.89)'
  ground-day: 'oklch(0.9702 0 0)'
  ground-night: 'oklch(0.12 0.005 285.823)'
  surface-day: 'oklch(1 0 0)'
  surface-raised-day: 'oklch(0.9524 0.0013 286.37)'
  surface-raised-night: 'oklch(0.257 0.0037 286.14)'
  muted-day: 'oklch(0.5517 0.0138 285.94)'
  muted-night: 'oklch(0.705 0.015 286.067)'
  control-day: 'oklch(0.94 0.001 286.375)'
  control-night: 'oklch(0.274 0.006 286.033)'
  segment-night: 'oklch(0.3964 0.01 285.93)'
  hairline-day: 'oklch(0.90 0.004 286.32)'
  hairline-night: 'oklch(0.28 0.006 286.033)'
  separator-day: 'oklch(0.74 0.004 286.32)'
  separator-night: 'oklch(0.40 0.006 286.033)'
  settled-green: 'oklch(0.7329 0.1935 150.81)'
  pending-amber-day: 'oklch(0.7819 0.1585 72.33)'
  pending-amber-night: 'oklch(0.8203 0.1388 76.34)'
  alarm-red-day: 'oklch(0.6532 0.2328 25.74)'
  alarm-red-night: 'oklch(0.594 0.1967 24.63)'
  spark-day: 'oklch(0.82 0.16 92)'
  spark-night: 'oklch(0.89 0.17 95)'
typography:
  title-display:
    fontFamily: 'Geist-Medium'
    fontSize: '28px'
    fontWeight: 500
    lineHeight: '34px'
    letterSpacing: '-0.7px'
  amount-display:
    fontFamily: 'Geist-Medium'
    fontSize: '48px'
    fontWeight: 500
    lineHeight: '54px'
    letterSpacing: '-1.5px'
  countdown:
    fontFamily: 'Geist-SemiBold'
    fontSize: '80px'
    fontWeight: 600
  display-large:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '57px'
    fontWeight: 400
    lineHeight: '64px'
    letterSpacing: '-0.25px'
  display-small:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '36px'
    fontWeight: 400
    lineHeight: '44px'
    letterSpacing: '0px'
  headline-medium:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '28px'
    fontWeight: 400
    lineHeight: '36px'
    letterSpacing: '0px'
  headline-small:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '24px'
    fontWeight: 400
    lineHeight: '32px'
    letterSpacing: '0px'
  title-large:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '22px'
    fontWeight: 500
    lineHeight: '28px'
    letterSpacing: '0px'
  title-medium:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '16px'
    fontWeight: 500
    lineHeight: '24px'
    letterSpacing: '0.15px'
  title-small:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '14px'
    fontWeight: 500
    lineHeight: '20px'
    letterSpacing: '0.1px'
  body-medium:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '14px'
    fontWeight: 400
    lineHeight: '20px'
    letterSpacing: '0.25px'
  body-small:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '12px'
    fontWeight: 400
    lineHeight: '16px'
    letterSpacing: '0.4px'
  num-pad-digit:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '30px'
    fontWeight: 400
    lineHeight: '36px'
  caption2:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '12px'
    fontWeight: 500
    lineHeight: '16px'
  overline2:
    fontFamily: 'System (SF Pro on iOS, Roboto on Android)'
    fontSize: '12px'
    fontWeight: 700
    lineHeight: '16px'
    letterSpacing: '0.1em'
rounded:
  xs: '2px'
  sm: '4px'
  md: '6px'
  lg: '8px'
  xl: '12px'
  field: '14px'
  2xl: '16px'
  3xl: '24px'
  4xl: '32px'
  full: '9999px'
spacing:
  tight: '4px'
  inline: '8px'
  group: '12px'
  page-inset: '16px'
  row: '16px'
  section: '24px'
components:
  button-primary:
    backgroundColor: '{colors.eclipse}'
    textColor: '{colors.ground}'
    typography: '{typography.title-medium}'
    rounded: '{rounded.3xl}'
    height: '48px'
    padding: '0 16px'
  button-primary-small:
    backgroundColor: '{colors.eclipse}'
    textColor: '{colors.ground}'
    typography: '{typography.title-small}'
    rounded: '{rounded.3xl}'
    height: '40px'
    padding: '0 14px'
  button-foreground:
    backgroundColor: '{colors.eclipse}'
    textColor: '{colors.snow}'
    rounded: '{rounded.4xl}'
    height: '56px'
    padding: '0 20px'
  button-danger-soft:
    textColor: '{colors.alarm-red-day}'
    rounded: '{rounded.4xl}'
    height: '56px'
    padding: '0 20px'
  button-tertiary:
    backgroundColor: '{colors.control-day}'
    textColor: '{colors.eclipse}'
    typography: '{typography.title-medium}'
    rounded: '{rounded.3xl}'
    height: '48px'
    padding: '0 16px'
  button-outline:
    backgroundColor: 'transparent'
    textColor: '{colors.eclipse}'
    typography: '{typography.title-medium}'
    rounded: '{rounded.3xl}'
    height: '48px'
    padding: '0 16px'
  button-danger:
    backgroundColor: '{colors.alarm-red-day}'
    textColor: '{colors.snow}'
    typography: '{typography.title-medium}'
    rounded: '{rounded.3xl}'
    height: '48px'
    padding: '0 16px'
  input:
    backgroundColor: '{colors.surface-day}'
    textColor: '{colors.eclipse}'
    rounded: '{rounded.field}'
    height: '48px'
    padding: '0 12px'
  card:
    backgroundColor: '{colors.surface-day}'
    rounded: '{rounded.3xl}'
    padding: '16px'
  list-row:
    textColor: '{colors.eclipse}'
    typography: '{typography.title-medium}'
    padding: '16px'
  section-header:
    textColor: '{colors.muted-day}'
    typography: '{typography.overline2}'
  chip-soft-small:
    typography: '{typography.caption2}'
    rounded: '{rounded.xl}'
    padding: '2px 8px'
  tab-track:
    rounded: '{rounded.3xl}'
    padding: '3px'
  tab-indicator:
    backgroundColor: '{colors.surface-day}'
    rounded: '{rounded.3xl}'
  num-pad-key:
    typography: '{typography.num-pad-digit}'
    rounded: '{rounded.xl}'
    height: '75px'
  passcode-well:
    rounded: '{rounded.full}'
    size: '26px'
  biometric-key:
    rounded: '{rounded.full}'
    size: '120px'
  asset-gauge:
    typography: '{typography.amount-display}'
    trackWidth: '18px'
    fillWidth: '10px'
    fillGap: '3px'
  groove:
    rounded: '{rounded.full}'
    height: '10px'
  lightning-key:
    rounded: '{rounded.full}'
    size: '44px'
  action-capsule:
    backgroundColor: '{colors.eclipse}'
    textColor: '{colors.snow}'
    typography: '{typography.title-medium}'
    rounded: '{rounded.full}'
    height: '56px'
  asset-trigger:
    textColor: '{colors.eclipse}'
    typography: '{typography.title-medium}'
    avatarSize: '28px'
  pager-dot:
    backgroundColor: '{colors.eclipse}'
    rounded: '{rounded.full}'
    size: '6px'
  avatar-generated:
    backgroundColor: '{colors.control-day}'
    size: '28px'
---

# Design System: Liqht App

## Overview

**Creative North Star: "The Quiet Instrument"**

The app is a calm, precise tool for moving money. The balance, the next action, and the state of a payment come first. The mechanism behind them (channels, node wallets, UTXOs) stays a step away. The surfaces are soft, rounded, and quiet. They do not compete with the numbers. The main button is ink. One blue accent, Current Blue, marks Lightning, links, and what is selected. Everything else is neutral zinc in two tonal layers.

This file records the incumbent system: heroui-native 1.1.2 defaults, themed through uniwind, with a base radius of 8px. It is the starting point of the redesign, not its final look. Each change to a token or component here needs approval and is recorded in this file. Screen-level layout lives in the surface briefs, not here.

Both appearances ship. The app follows the system setting ("Appearance: System"). The same role tokens resolve to day and night values. The app map captures show night only, so day values need their own review.

**Key Characteristics:**

- Neutral zinc ground with one saturated accent (Current Blue).
- Large continuous-curve radii: 24px containers, 14px fields, pill controls.
- Flat tonal layering. Night mode separates layers with a hairline ring, not with shadows.
- System font in two weights (regular for numbers and headlines, medium for titles and labels); Geist for the onboarding and local auth titles, the lockout countdown, and the Home asset amount.
- Soft status chips (15% tint) carry state: running, pending, failed.
- Native chrome: system tab bar, native stack headers, native sheets and menus.

## Colors

A restrained palette: tinted zinc neutrals in two tonal layers, one blue accent, one decorative yellow, and three status hues.

### Primary

- **Current Blue** (oklch(0.6204 0.195 253.83), ≈ #0485F7): the same value in day and night. Lightning, links, and selection, never a button's fill: the selected tab bar icon, the focus outline, selected switch tracks, the text cursor, and the zap of a running node in Settings. On Home it marks Lightning parts and links: the Lightning fill of the gauge and the groove, the zap of an active Lightning key, and the Lightning zap in the asset search. Its soft form fills soft chips; a 10% tint fills icon badges.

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

- **Spark** (day oklch(0.82 0.16 92), ≈ #E9C025 · night oklch(0.89 0.17 95), ≈ #FED835; `--spark`, `bg-spark`): lightning yellow. Decoration only, as foil: the tip of the bolt on Intro, the app icon, and the splash. Never text, buttons, focus, links, or status.

### Status

- **Settled Green** (oklch(0.7329 0.1935 150.81), ≈ #17C964): status chips for node running (for example "Node running" in Settings), channel active, and payment paid ("Paid"); the selected account check. Lightning's Active (the Home pill and the Lightning tab's key) is Current Blue, not Settled Green.
- **Pending Amber** (day oklch(0.7819 0.1585 72.33) · night oklch(0.8203 0.1388 76.34)): connecting, opening, pending, routing, background-payment notes.
- **Alarm Red** (day oklch(0.6532 0.2328 25.74) · night oklch(0.594 0.1967 24.63)): offline, failed, danger zone, destructive buttons, invalid fields.

### Named Rules

**The Role Token Rule.** Color comes only from role tokens (`bg-surface`, `text-muted`, `bg-accent`, `*-soft`), so day and night resolve by themselves. Raw color values exist in three places only: the QR code (#000000 on #ffffff, for scanner contrast), the Android fallback tint of `UiBlurCard`, and the generated avatar palette (DiceBear, CC0: the blues and zincs listed in `common/GeneratedAvatar/generated-image.ts`, on the Control fill). The Intro bolt, the passcode wells, the biometric key, the lockout countdown, the asset gauge, the groove, and the Lightning key shade with black and white over the page background, and the bolt's foil takes Current Blue and Spark from their tokens.

**The Spark Rule.** Spark is foil, never a control or a state. Pending Amber sits close to it, so Spark on a chip, badge, or text would read as a warning.

**The Deboss Rule.** Decoration is pressed into the page, not drawn on it: a blind deboss with no color of its own, lit from the top-left, so the walls facing the light catch it and the others fall into shadow. On paper (day) the shadow side carries the shape. On black card (night) shadows vanish, so lit edges and a faint sheen on the pressed floor carry it, with an edge a little sharper than on paper. A floor clearly lighter than the page, or a hard edge, reads as a raised piece, not a press. Foil is the only color in pressed decoration: one foil, its color running from Current Blue to a Spark tip. A pressed shape can also hold data fills: the asset gauge and the groove, with ink (Foreground) for the wallet and Current Blue for Lightning. A data fill shows a value, never decoration. The passcode wells and the biometric key are the pressed controls: 26px wells, 16px apart, with a floor a shade off the surface so they stay closed on the page and on a white sheet. Each digit lays a 20px drop of ink on the floor, under the walls' shadow and light (Foreground; Alarm Red and one sideways shake for a wrong entry). A lockout's countdown is pressed the same way, where the wells were: 80px Geist SemiBold figures in fixed cells, `m:ss`, a shallow press with a floor a shade below the page. The biometric key is one 120px round well, its 44px biometric icon in Foreground and its action under it; a press sinks it deeper. The Lightning key on Home is the same press scaled down to 44px. Every round or pill press in views is `UiDeboss`, at three depths (shallow for the groove, medium for the wells and the Lightning key, deep for the biometric key, which a press sinks one step deeper) and on the page or a raised surface; the gauge (Skia) and the countdown (SVG) draw the same light in their own renderers.

**The Soft Status Rule.** A state shows as a small soft chip (status color at 15% behind status-tinted text), with a spinner while the state is still changing. Full-strength status fills are for the destructive button only.

## Typography

**Display / Body / Label Fonts:** The system face (SF Pro on iOS, Roboto on Android), for every `UiText` role. `global.css` declares Chakra Petch SemiBold (`--font-sans`, display to title roles) and Inter (`--font-serif` and `--font-mono`, body to label roles), but those files are not bundled, so the system face renders for them. Amounts and identifiers use the `font-mono` class, which also renders as the system face today.

**Geist** is the one bundled face (`--font-display` Geist-Medium, `--font-display-semibold` Geist-SemiBold, files in `assets/fonts`). It is used in onboarding and local auth, and for the asset amount on Home: page and sheet titles (`title-display`, `font-display`), the lockout countdown (`countdown`, Geist SemiBold), and the amount inside the Home gauge (`amount-display`, Geist Medium). Number pad digits stay in the system face.

The scale follows Material 3 role names in `UiText`. Headlines and amounts are regular weight; titles, labels, and buttons are medium. Body text carries positive tracking (0.25–0.5px).

### Hierarchy

- **Amount Display** (Geist Medium, 48/54, -1.5px): the asset amount inside the Home gauge, on the ring's baseline; the symbol after it is title-medium, regular, in Muted.
- **Title Display** (Geist Medium, 28/34, -0.7px): the title of every onboarding and local auth page, of the Reset app sheet, and of the sheets that are a task or a question of their own (`UiBottomSheetTitle`): the danger confirms, Rename account, Turn on Lightning, a setting's options.
- **Display** (regular, 57/64 large, 36/44 small): the app name on the Intro screen and the faucet amount. Rare.
- **Headline** (regular, 28/36 medium, 24/32 small): screen-level amounts (detail screens at 24) and page headings. headline-small is the third most used role.
- **Title** (medium, 22/28 large, 16/24 medium, 14/20 small): sheet and card titles (16), activity amounts (14), stack header titles (16).
- **Body** (regular, 14/20 medium, 12/16 small): body-medium is the most used role (42 files), usually in Muted. body-small carries timestamps and fine print.
- **Label** (medium, 12/16 `caption2`; bold uppercase 12/16 with wide tracking `overline2`): chip text and captions; `overline2` in Muted for list section headers ("WALLET", "ACCOUNTS").

### Named Rules

**The Two Weights Rule.** Numbers and headings are regular; things the user reads as a control or label are medium. Bold appears only in uppercase section headers. Geist titles (medium) and the Geist countdown (semibold) are the exception, in onboarding and local auth only. The Home asset amount is the other exception: display numerals in Geist Medium.

## Layout

A single phone column. `useAppPaddings` gives a 16px side inset and the safe-area insets top and bottom. `UiPage` (50 screens) stacks sections with a 24px gap and footers with a 12px gap, on a 16px content inset. Inside sections, gaps are 12px (the most common), 8px, 4px, and 16px. Explicit padding classes are rare (22 files): spacing comes from component defaults (16px card and row padding). Home Overview stacks its parts with a 16px gap (`gap-4`). The asset carousel runs edge to edge with a -16px margin. No breakpoints: iPad runs the phone layout. In onboarding and local auth only, content and actions sit in a centered column capped at 440pt (`readable-column` in `global.css`, the width of the widest iPhone, so phones never see the cap); Home and Settings do not use it.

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

Large continuous-curve ("squircle") corners on every container and control (`borderCurve: 'continuous'`). The radius scale derives from an 8px base: 2, 4, 6, 8, 12, 14 (fields), 16, 24, 32. Containers (cards, list groups, alerts, dialogs, menus, toasts, tab tracks) use 24px. Fields use 14px. Buttons are pills (24px at 40–48px height, 32px at 56px). Menu items use 16px, chips 12–24px by size, num pad keys 12px. Avatars are a full circle for people, accounts, and dapps; generated asset icons are rounded squares (radius 28% of the size). Borders are rare: fields have none by default, and only the outline button and the secondary tab style draw a 1px Hairline.

### Named Rules

**The Nested Radius Rule.** A container is 24px, a field inside it is 14px, and a control is a pill. No square corners anywhere.

## Components

### Buttons

Pill-shaped, medium-weight labels, with a slight press scale.

- **Sizes:** sm 40px high (14px side padding, 6px gap, 14/20 label), md 48px (16px, 8px gap, 16/24 label, the default), lg 56px (20px, 10px gap, 18/28 label, 32px radius). Icon-only buttons are square.
- **Variants:** primary (Foreground fill, Background label, so it inverts with the theme: ink-black by day, white at night; set over heroui in `global.css`), secondary and tertiary (Control fill, foreground label), outline (transparent with a 1px Hairline), ghost (transparent), danger (Alarm Red fill, Snow label), danger-soft (Alarm Red at 15%).
- **Solid when disabled (`UiButtonForeground`):** the same main button for onboarding, local auth and Home's capsule. Disabled, it turns a solid Muted fill instead of going translucent. Each screen has one main button.
- **Danger-soft for destructive actions:** Reset app (the Reset app sheet and a permanent lockout) uses danger-soft at lg.
- **Press:** scales to 0.985 (corrected by width) over 300ms ease-out, and a highlight fades in over 200ms.
- **Disabled:** 50% opacity, no touch. **Pending** (`UiSubmittingButton`, `UiButton/pending`): a small spinner in the label color, and the button is disabled.
- **In use:** Home's primary actions are the ink capsule (see Signature Components). A Lightning screen's main button is ink too: its zap carries the blue.

### Chips

Small rounded tags for state. Sizes sm (2px × 8px padding, 12px radius, 12px label), md (4px × 12px, 16px radius, 14px label), lg (6px × 16px, 24px radius, 16px label). Variants: primary (solid), soft (15% tint), secondary (Control fill), tertiary (transparent). In the app, every status chip is sm soft: green for running or active, amber for connecting or opening (with a spinner), neutral for idle or closing, red for offline. A chip that only names a fact (Imported, Each time, Current) is neutral soft too.

### Cards and List Groups

A Surface with 24px corners, the surface shadow, and 16px padding. Card titles are 18px medium; descriptions are 16px Muted. List groups are the most used component (68 files): a Surface with no padding, rows of 16px padding and a 12px gap, a medium 16px title and a 14px Muted description, separated by hairline Separators. Pressable rows (`UiListGroupPressableItem`) add a scale and ripple press. A section header (`overline2`, uppercase, Muted, 12px below) sits above each group, with an optional action on the right.

### Inputs

Borderless fields, 48px minimum height, 12px side padding, 14px radius, on the Surface color with the field shadow. Focus: an accent outline on iOS, a 1.5px accent border on Android. Invalid: the same in Alarm Red, with a `FieldError` below. Placeholders are Muted. A label sits 6px above the field. Prefix and suffix slots (for example the "sats" unit) sit 12px in from the edge.

### Tabs (segmented control)

A Fill track with 3px padding and 24px radius. The selected pill is the Segment color with a light shadow; labels are 16px medium, Muted when not selected. The pill springs between tabs (stiffness 1200, damping 120). Used for the asset page (Activity / Lightning) and the length of a recovery phrase (12 / 24 words).

### Navigation

- **Tab bar:** the system tab bar (`NativeTabs`) with two sections, Home and Settings, and SF Symbols (`house.fill`, `gearshape.fill`). Selected tint is Current Blue; unselected is Muted. On iOS this is the system glass bar.
- **Stack headers:** native headers with no shadow, a minimal back button, and a 16px medium title (`UiStackHeaderTitle`). Onboarding headers are transparent.
- **Header actions:** native toolbar buttons and menus on iOS (round glass buttons); ghost icon-only sm buttons with 20px Lucide icons on Android.
- **Sheets and menus:** heroui `BottomSheet` (native sheet with a grabber, Surface background, 20px content padding). A page opens its own through `UiBottomSheetControlled` (`isOpen`): the content mounts for each opening, and a sheet with work under way cannot be swiped away. The account switcher is a menu shown as a bottom sheet. Connect a dapp, dapps, and dapp requests are native modals; the scanner is a full-screen one.

### Feedback

- **Alerts:** a row on a Surface (12px padding, 12px gap, 24px radius) with a status icon, a status-colored title, and a Muted description. Used in 33 files for custody notes, background payments, and failures.
- **Toasts:** an Overlay card (24px radius, 16px padding) that springs in from the edge and stacks.
- **Danger confirms (`DangerConfirmSheet`):** a sheet, never a dialog: the question as its title, the consequence in Muted, a Pending Amber line for what else is lost, then Cancel (tertiary) and the action (danger) side by side. The button that opens it is a quiet one at the page's end (`UiButtonGhostDanger`).
- **Skeletons:** Muted at 30% with a 1.5s shimmer. Text lines 6px radius, buttons as pills.
- **Empty and error regions (`UiEmpty`):** centered, a 40px icon tile, an 18px medium title, a Muted description, and a primary "Try again" button on errors.

### Signature Components

- **Asset gauge (`AssetGauge`):** a half ring drawn with Skia, one per slide of the edge-to-edge asset carousel. The track is an 18px press of The Deboss Rule (paper floor black at 6% with inner shadows; night floor white at 4.5% with a lit edge of white at 24%). In it run 10px fills with round caps, 3px apart: the wallet in Foreground at 80%, Lightning in Current Blue. The amount sits inside the ring on its baseline in `amount-display`, the symbol after it in title-medium Muted, regular. A tap on it opens the asset's page.
- **Channel ring (`AssetGauge` inner ring):** for an asset with Lightning, a second pressed ring inside the gauge at 80% of its radius (a 12px track, 5px fills). Its whole length is the channel's capacity, never the total: what it can send solid Current Blue, what it can receive dotted Current Blue (room, not money). Opening draws the send part dotted in Pending Amber; an offline channel draws the last figures at 30%; every other state leaves the track empty. Amounts hidden: neither ring splits.
- **Lightning pill (`AssetSlide`):** inside the gauge above the amount, a shallow pressed pill (28px high, a 44px hit target) with the state's mark in the state's tone (a filled zap for Active, a spinner while it changes, an outline zap otherwise; Active Current Blue; Opening, Connecting, Starting, Waking Pending Amber; Offline Alarm Red; the rest Muted), its label in Foreground (the tones fail text contrast at 12px), and a chevron. It opens the asset's page on Lightning. The gauge legend's second line is "Can send / Can receive" with a solid and a dotted swatch, or the state's sentence; its height is reserved so the capsule never moves.
- **Groove (`Asset/components/Groove`, on `UiDeboss`):** a pressed groove (10px by default) filled from the left with data segments: the wallet and Lightning parts of an asset's total, or what its channel can send (Current Blue; dotted Pending Amber while the channel opens, as on the ring).
- **Status key (`Asset/components/StatusKey`):** the 44px pressed key of the Lightning tab, the biometric key's press scaled down, with a Lucide zap or a spinner in the state's tone.
- **Asset page (`/asset`):** the asset's icon (48px) and its name with a round copy button that copies the asset ID (the symbol is the header title, the network a chip), then the fact chips, the total in `amount-display` with the groove split and its legend, what to know before trusting the token (`TrustNotice`), the ink capsule (`AssetActions`), Show on Home and Hide for a token the app does not know, and the activity. Once Lightning takes part in the asset, the tabs Activity | Lightning (heroui `Tabs`, a full-width track with equal segments, the tab in the URL); without it, no tabs. There is no About: what it would say is the head. Activity groups each date's rows in one Surface card, as Home's Activity card. The explorer sits in the header.
- **Several networks:** a pill by the total, "8 networks" with a chevron, unfolds the total's groove into one per network (56px rows, 260ms) and folds it back; a row opens the network's sheet. A name with a chevron down opens the one list to pick a network from (`NetworkSelect`); a row with a chevron right opens details. The two never swap.
- **Fact chips (`Asset/components/FactChips`):** one 44px pill per fact (Native, or Verified with a Settled Green seal, Listed without one, Unlisted in Pending Amber; the issuer's domain; the network) with a 34px pressed mark at its start and an info icon at its end; the test network's pill has a dashed Muted outline instead of a fill. A tap anywhere on a pill opens a heroui `Popover` with the mark, a title and one or two sentences. An unlisted asset's page shows the full asset ID in monospace groups of four, four to a line, in a card with its copy button, to check with whoever sent it.
- **Test networks (`TestNetworkChip`):** a dashed Muted outline with a flask, 28px high, wherever the app names a test network: beside the account on Home, where it opens the networks, and on a dapp's request. A main network is a plain soft chip.
- **Dapp request (`ConfirmationLayout`):** who asks and the network stay at the top, without a rule; what is asked scrolls with its details folded. A dapp that is not the site it claims to be gets a danger alert before anything it asks, Reject as the ink button and the action as quiet red text under it. The outcome reads as the transaction page: `MoneyHead`, the facts, the quiet explorer link.
- **Scanner (`UiQrScanner.Screen`):** the camera fills the screen in the dark theme whatever the app's; a 260px frame, what it takes under it, and Paste at the bottom, where a code it can't read is explained.
- **Lightning tab (`Asset/components/LightningTab`):** a Card with the status key beside the state as a title-small line in Foreground and its sentence in Muted under it, the channel groove with "Can send / Can receive", the reserve line, and one Move button; then Manage channels, the fee balance under Settings for an issued asset, and Close channel as a quiet danger row confirmed in a dialog.
- **Transaction page (`/transaction`):** centered head, a 64px deep pressed circle with the direction mark (the activity row's mark grows into it, a shared element transition), the title, the signed amount in `amount-display` with the unit Muted, a soft status chip and the date; then the facts (fee or "Paid by the sender", other assets changed, the transaction ID shortened with copy) and a quiet explorer link. A held transaction's Release coins is a quiet danger action confirmed in a dialog.
- **Ink capsule (`AssetActions`):** Send and Receive as one capsule, 56px high, full radius: two large Foreground buttons (`UiButtonForeground`) edge to edge, their Background labels, and a 1px divider in Background at 25%. It inverts with the theme, as the Foreground button does.
- **One selector for assets:** every screen that picks an asset opens `AssetSearchSheet`; never a `Select` or a list of its own. The trigger is `AssetTrigger` where the page starts with the asset (Home, Send), and `AssetLabel` on an amount's line (Open a channel). `AssetSelect` joins a trigger with the list.
- **One page per kind of thing:** a transaction reads the same just sent (`SendResult`) and in the activity (`/transaction`): `TransactionHead`, the facts, the quiet explorer link. An invoice reads the same just created and in the list: `InvoiceSummary`. A recipient is `TransferRecipient`, in Send and in a dapp's request.
- **Facts (`DetailList`):** labelled facts (`DetailRow`, `CopyFactRow`) in one card with a hairline between them.
- **A fact that can change (`EditableFact`):** a setting with a working default is a row that shows its value (Fee speed, Maximum fee, Expiry); a press opens a sheet with that one choice. Send and Receive have no "Advanced" section, and never show the node's own parameters: those belong to the expert tools in Settings (Lightning › Advanced: Pay with parameters, Invoice with parameters).
- **The node's own parameters (`ParameterList`):** Pay with parameters and Invoice with parameters look like Send's review and Receive's invoice: the money head or the big amount, then the facts with a default (Maximum fee, Expiry). The other parameters take no place until "Add a parameter" (a Current Blue row) adds one from a sheet, where each says in one line what it does; a set one is a fact row whose sheet can also remove it. A parameter that risks money keeps its Pending Amber alert on the page while it is set.
- **Asset trigger (`AssetTrigger`, `AssetSearchSheet`):** above the gauge, a 28px avatar, the symbol (title-medium), the name (body-large, Muted), and a chevron down. It opens the asset search sheet: a search field, filter tags (heroui `TagGroup`, single selection), the Lightning zap in Current Blue, and the selected asset marked with the Settled Green check, as the account list marks the current account.
- **Window pager (`AssetsCarouselDots`):** at most five dots. The current dot is 18×6 Foreground, others 6px Muted at 40%, and an edge dot shrinks to 4px when more slides lie beyond. It sits on the right of a row with "Updated …" and the eye toggle on the left, above the asset trigger.
- **Asset icon (`common/AssetIcon`):** a DiceBear (CC0) image in heroui's Avatar on the Control fill, in the raw palette of The Role Token Rule: a rounded square (radius 28% of the size) for assets with no logo.
- **Generated avatars (`common/GeneratedAvatar`):** accounts and dapps get a round image from the same palette: `AccountAvatar` drawn from the account's id, so a rename keeps it, and `DappAvatar` from the dapp's site, so a dapp that takes another's name looks different. The person picks the style in Settings › Avatar style (Rings unless picked); assets follow it, and stay on Rings under Initials.
- **Settings rows:** the root and the settings under it are cards of plain rows: the title, the current value in Muted, a chevron (`UiListGroupValueItem`), no icon. One choice of several opens a sheet of radios (`UiRadioGroupListItem`). An icon heads a row only where it has a state to tell (Lightning) or tells kinds apart (`UiDebossIcon`).
- **A list never grows inside another page:** the parent shows one row, or a preview of at most three and an "All …" row with the count; the list has its own page (accounts, dapps, Lightning networks).
- **Activity card (`ActivityPreview`):** a Card whose head ("Activity" and a chevron) is the link to the asset's page on Activity, then the 3 newest activity rows, each opening its transaction's page. No "Show all" footer.
- **Activity row (`ActivityRow`):** a 20px Muted mark (arrow, zap, hourglass), the title (a payment's description, never its state) over a one-line Muted description; on the right the signed amount (title-small), under it the soft status chip (Pending, Paying, Failed) while it has one, then the time (body-small, Muted).
- **Units:** one display unit for the native coins (BTC, L-BTC) everywhere they show, on-chain and on Lightning: whole coins by default, sats in Settings › Display unit. Issued assets read in their own symbol. A long sats amount steps the gauge's numerals down to fit the ring.
- **Status chips (`LightningStatusChip`, `ChannelStateChip`):** sm soft chips, with a spinner while the state is still changing.
- **Num pad (`UiNumPad`):** ghost keys 75px high with a 12px radius, 30/36 regular digits (larger and lighter than a title, as the system passcode pad), 40px between keys and 16px between rows; delete is a 22px backspace icon, shown only once there is a digit to delete (as the system pad). The slot left of zero holds an extra key (biometrics, or Cancel on Set passcode). On the lockscreen and the Confirm sheet the state is the pad's top row: a one-line Muted note, then the wells (or the countdown) 16px above the keys, the pad's own row gap; the title stays at the top.
- **App icon and splash (`assets/`):** the Intro bolt, whole and flat, with the same foil from Current Blue to a Spark tip. The icon is a Snow bolt on a near-black ground (#1D1D21 to #060607); every environment but production gets a banner with its name at build time. The splash is the bolt alone on Ground: Eclipse by day, Snow at night.
- **Icon badge (`UiIconBadge`):** an accent or danger icon on a 10% tint tile (12–24px radius by size). Used on the wallet session error.
- **Auth page frame (`LocalAuthForm`, `AuthHeader`):** the title top-left in `title-display`, a Muted body-medium hint 10px below it, and the state on the pad's top row (see Num pad). The page sits in the 440pt `readable-column`.
- **Passcode wells (`PasscodeWells`):** the pressed wells of The Deboss Rule, filled with Foreground ink per digit and Alarm Red ink on a wrong entry or a mismatch, with one sideways shake.
- **Biometric key (`BiometricKey`):** the method's icon in a 120px press of The Deboss Rule, and 32px under it the main button (`UiButtonForeground`, lg, full width) that names the action. The press is the mark, the button is the control. The same pair serves the lockscreen, the Confirm sheet, and Enable biometrics. Where the system prompt opens by itself (the lockscreen, the Confirm sheet), the button and the reset link show only after a prompt failed or was cancelled; their place stays empty until then.
- **Pressed countdown (`PressedTime`):** during a lockout it replaces the wells, in `countdown` figures pressed into the page, announced as a timer.
- **Reset app sheet (`ResetAppSheet`):** one bottom sheet shared by the Lockscreen, Settings, and the wallet session error: a `title-display` title, a field that enables the reset once RESET is typed, and a danger-soft pill.

### Iconography

Lucide icons through `UiLucideIcon`: 20px in list prefixes and header buttons, 18px in buttons and section heads, 16px for inline toggles and chevrons, colored by role classes. SF Symbols appear only in native chrome (tab bar, iOS toolbar). A custom icon font (`app-icons.ttf`, about 90 glyphs) is bundled but not used.

### Motion

Short and functional. The press scale is 0.985 over 300ms; highlights take 200ms. Switch tracks change color in 175ms. Tab pills and switch thumbs use stiff springs. Spinners turn once every ~0.9s. Only the Settings root animates on entry (fade up, staggered by 100ms). No haptics.

**What both pages show moves between them** (`SHARED_MOVE`, 400ms, ease-out), there and back: the asset's icon and total from Home to its page, and an activity row's mark into the pressed circle of the page it opens. At most two elements move at once, and none with Reduce Motion. The page is there at once with what the row knows; a move never waits for data. Settings, the steps inside a flow, sheets and tabs do not use it. A frame that clips its content (`PressableFeedback` does) hides what flies out of it on Android: let it overflow.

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

- **Don't** hard-code colors. The only allowed raw values are the QR code's black on white, the Android blur fallback, and the generated avatar palette.
- **Don't** use full-strength status fills for state; Alarm Red fill is for the destructive button only.
- **Don't** add drop shadows to separate layers in night mode; use the tonal step and the hairline ring.
- **Don't** add per-screen padding where `UiPage` and component defaults already give the spacing.
- **Don't** mix icon sets inside app content: Lucide in content, SF Symbols only in native chrome.
- **Don't** rely on `font-sans` or `font-serif` to change the face: the declared Chakra Petch and Inter files are not bundled, so both render as the system face. Geist (`font-display`, `font-display-semibold`) is bundled and belongs to onboarding and local auth titles, the countdown, and the Home asset amount.
