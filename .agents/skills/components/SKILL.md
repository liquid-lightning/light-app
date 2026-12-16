---
name: components
description: Use whenever work creates, modifies, refactors, reviews, styles, composes, or places any React component or conditional JSX; uses or restyles heroui-native components; adds a reusable Ui* component; designs compound, polymorphic, Context, or controlled/uncontrolled APIs; handles parent-child layout ownership, hooks and effects, skeletons, loading/error/empty/data states, or render-prop data loaders. Covers heroui-native usage, the ui/ layer, common business components, and feature- or page-owned components.
---

# Components

This is a **React Native** project. **heroui-native is its design system**: its
components are themed, `HeroUINativeProvider` is mounted in the root layout, and
application code uses them directly:

```tsx
import { BottomSheet, Button, TextField } from 'heroui-native'
```

Styling goes through uniwind's `className`, with `class-variance-authority`
(cva) for real variant axes and `cn()` (tailwind-merge) to compose classes.
Icons go through the icon components already in `ui/`.

heroui-native, its theme tokens, the `ui/` layer, and the existing icons are
the one design system. Features compose it; they do not grow a parallel one —
no feature-local buttons, inputs, color sets, or icon helpers next to it.

## Find What Exists Before Writing

1. Check the installed version of the library in question (its
   `node_modules/<package>/package.json`). Documentation, examples, and issues
   describe some version; make sure it is this one.
2. For heroui-native, read the docs for that version —
   https://heroui.com/native/llms.txt indexes them — then the package's own
   types and source in `node_modules/heroui-native`, then its repository and
   issues when behavior is unclear. These are React Native libraries; their
   APIs differ from their web namesakes.
3. Search `ui/` and `common/` by the behavior you need, not by the name you
   expect, and read the closest existing component and a few of its real
   consumers. They show the local import paths, tokens, file shape, and usage.

Write a new component only when none of that already covers the behavior.
Adding a package is a dependency change: raise it instead of installing it
mid-task.

## Where A Component Lives

Every component is placed by one rule from **file-structure**: at the narrowest
owner that contains all of its real consumers. A component used by one page
lives inside that page; one shared by several parts of a feature lives at that
feature's boundary. It moves up only when real consumers cross a boundary —
not for hypothetical reuse, an import count, or reuse within one owner.

Climbing far enough ends at the root of `src/`, where two owners sit side by
side. Which one a component reaches depends on one question: does it know about
the product?

```text
src/
├── ui/      # reusable UI that knows nothing about the product
└── common/  # product components used across unrelated areas of the app
```

- **`common/`** holds components with product meaning — an entity card, a
  business form section, an app-wide fallback — used from areas so far apart
  that no nearer owner contains them all. They are named for their product
  responsibility. `common/` is a real owner, not a catch-all: complex
  components in it are organized recursively by responsibility.
- **`ui/`** holds components that would work unchanged in any app. They depend
  on packages and other `ui/` modules only; dependencies point into `ui/`, never
  out of it. A component that reaches for application state, API modules,
  stores, or routes belongs to the product side however generic it looks.
  Being complex, reusable, or compound does not make a component `ui/`.

Everything in `ui/` — files, folders, and exports — carries the `Ui` prefix, so
the layer is recognizable at every import site.

A shared component, in `ui/` or `common/`, serves all of its consumers. One
feature's visual or behavioral request does not change it; that need becomes a
variation or a composition around it.

The design guidance in the rest of this skill (composition, Context, state
contracts, effects, layout ownership, async states) applies to components on
every level, not only to `ui/`.

## The `ui/` Layer

`ui/` holds two kinds of components.

### Restyles of heroui-native components

When a treatment of a heroui-native component recurs — the same variant,
classes, or surrounding structure in several places — it gets a name, in a
folder named after that component:

```text
ui/
└── UiButton/
    ├── outline-primary.tsx   # UiButtonOutlinePrimary
    └── ghost-danger.tsx      # UiButtonGhostDanger
```

Each file default-exports one `Ui{Component}{Variation}` built on the
heroui-native component. It fixes the props it decides and passes the rest
through, so callers keep the full upstream API:

```tsx
// ui/UiButton/outline-primary.tsx
import { Button } from 'heroui-native'
import type { ComponentProps } from 'react'

import { cn } from '@/theme/utils'

export default function UiButtonOutlinePrimary({
  className,
  ...rest
}: Omit<ComponentProps<typeof Button>, 'variant'>) {
  return (
    <Button
      {...rest}
      variant='outline'
      className={cn('border-accent text-accent', className)}
    />
  )
}
```

Consumers import the exact file: `@/ui/UiButton/outline-primary`.

A look needed in one place is not a restyle; it stays as props or `className`
at that call site. A change every instance should share — radius, colors,
typography — belongs to the theme tokens in `global.css`, which heroui-native
reads, not to a restyle.

### Own reusable components

Components heroui-native does not provide — `UiText`, `UiNumPad`, `UiEmpty`,
and the like — written once the lookup above comes up empty.

Build them from whatever fits the behavior: heroui-native parts,
`@rn-primitives/*`, plain React Native, a canvas. The building blocks are an
implementation detail; the layer and naming rules stay the same. A
self-contained component is one file, `UiName.tsx`; one with private parts,
assets, or helpers becomes a folder, `UiName/index.tsx`, organized by
**file-structure**.

When a component wraps an upstream one, preserve the upstream props, ref,
semantics, and accessibility behavior, and forward `style` and `className` so
callers can compose.

## Styling Belongs To The Component That Renders It

A control's visual language — colors, typography, backgrounds, borders, radii,
shadows — its interaction states (pressed, disabled, selected, invalid), and
the accessibility props that describe it (`role`, `accessibilityLabel`,
`accessibilityState`) are owned by the component that renders it:
heroui-native for its components, the `Ui*` component for ours. Express states
the way that component does: heroui-native's state props, or `Pressable`'s
state callback.

Consumers style for structure: layout, positioning, sizing, spacing, and the
placement of children. Passing `className` for that is expected. Rebuilding a
component's visual or interaction states in a consumer is not; when such a
treatment is intentional and recurs, it is a restyle in `ui/`.

## Polymorphism (`asChild` via Slot)

Let a caller swap the rendered component with an `asChild` boolean backed by
`@rn-primitives/slot`. The slot is typed per host component, so pick the one
matching what the component renders — `Slot.Text`, `Slot.View`, `Slot.Pressable`
or `Slot.Image`:

```tsx
const Component = asChild ? Slot.Text : RNText

return <Component className={cn(textVariants({ variant }), className)} {...props} />
```

`UiText` and `UiSubmittingButton` are the working examples.

Slot merges the props it receives onto its single child, so a render target must
accept the forwarded ref and spread what it is given onto a real host component.
Preserve semantics: polymorphism swaps the element, not the meaning — do not use
it to make a button behave as a link, and keep `role` and accessibility props
consistent with what the component still is.

## Compound Components

Use the compound pattern when a component has meaningful
parts that should compose independently while sharing one coherent behavior.
heroui-native ships several components this way — `Accordion`, `Tabs`,
`Select`, `Dialog` and `BottomSheet` all expose parts as `Component.Part` — and
a restyle in `ui/` should keep that shape rather than collapse it into one
prop-heavy component. The same applies to product components decomposed into
Root, Trigger, Content, Indicator, or similar roles.

Compound parts do not require Context by default. Use the local Context boundary
below only when the parts genuinely need shared state or behavior.

## Context As A Local Composition Boundary

Use Context when one coherent component, feature, or page subtree has several
parts that need the same state, derived values, or actions, and explicit props
would cause prop drilling or fragmented ownership.

Place the Provider at the narrowest owner that contains all real consumers.
Keep state and actions in that owner and expose them through a guarded consumer
hook. Derive the context value type from its owning value hook or factory when
practical instead of declaring a parallel type manually.

```tsx
const XContext = createContext<XState | null>(null)
const useXContext = () => {
  const ctx = useContext(XContext)
  if (!ctx) throw new Error('X parts must be used within X')
  return ctx
}
```

Do not introduce Context when local state and explicit props remain clearer. Do
not use it to duplicate server state owned by the data-fetching layer or durable
client state owned by the state-management layer.

## Controlled / Uncontrolled

Choose the state contract that fits the component. Do not require every
component to support both modes.

- Use an uncontrolled mode when the component can own its interaction state.
- Use a controlled mode when a parent must own that state.
- Support both when the same reusable component genuinely needs autonomous and
  parent-driven usage. Accept `defaultX` for the uncontrolled seed and
  `x` + `onXChange` for controlled usage; never switch modes after mount.
- Use `x !== undefined` only when `undefined` unambiguously means uncontrolled.
  If `undefined` is a valid controlled value, define an explicit contract instead.

## Avoid useEffect

Treat `useEffect` as exceptional. Before adding one, prove that the component
must synchronize with a lifecycle that no existing declarative abstraction
already owns. The mere presence of an external source does not justify an
effect: when the source fits an async or server-state model, prefer the
repository's data-fetching layer, such as TanStack Query, so request lifecycle,
caching, retries, deduplication, and cancellation stay outside the component.

Use an effect only as the final option for synchronization that genuinely
belongs to the component: an imperative native module or handle, a third-party
imperative library, or a subscription that cannot use `useSyncExternalStore`.
Do not use it as a general-purpose way to run component logic.

| Instead of `useEffect` for… | Prefer |
| --- | --- |
| Fetching data | The data-fetching layer, such as TanStack Query — see **api-integration** |
| Derived or computed state | Compute during render, or use `useMemo` for expensive computation |
| Subscribing to an external store | `useSyncExternalStore` or store selectors — see **state-management** |
| Responding to a prop change | Compute during render or lift state up |
| Resetting state on prop change | A `key` prop that remounts the owned subtree |
| Handling a user action | The event handler itself |

If a React data-flow or event-driven pattern expresses the behavior, use it
instead of adding an effect.

## Parent Owns Placement

A child owns its internal structure, content, internal visual treatment, and
local show/hide behavior. It must NOT own the styles that place it within its
parent: surrounding layout, positioning, sibling-dependent sizing, route-level
offsets, or dock dimensions. Apply those external layout styles through a parent
wrapper so the child renders correctly in any correctly-sized slot.

This rule governs runtime layout and styling ownership, not source-file
placement. Locate the component itself according to **file-structure**.

### Docked / sheet surfaces — two-layer split

1. A **generic container** (bar/sheet) owns only open/close behavior and a content slot.
2. The **owning page or layout** applies absolute/flex/grid placement and
   surrounding offsets through its wrapper.
3. The **business content** fills the provided slot without knowing the page,
   shell, sibling panels, or external geometry.

The container never decides its own position in the page.

## Component internal ordering

Order a component file as imports → types/interfaces → component. Inside the
component, call hooks before any conditional return, then keep computed values,
handlers, and render:

```tsx
export function MyComponent({ title }: Props) {
  const [open, setOpen] = useState(false)
  const items = useMemo(() => data?.filter(item => item.active), [data])
  const handlePress = () => setOpen(true)

  return <Button onPress={handlePress}>{title}</Button>
}
```

## Skeletons

A skeleton must preserve the real content's visible geometry: the same occupied
space, primary dimensions, and row/section arrangement. It does not need to copy
the real view tree or every decorative detail, but swapping in data must not
cause a layout shift. For lists, render several skeleton rows to represent a realistically
populated list.

## Ordered Async-State Rendering

For mutually exclusive async states in one UI region, use one ordered waterfall:
loading → error → empty → data. Base blocking loading and error states on the
absence of usable data, not on query flags alone. Existing cached or stale data
normally remains the data state during a background refetch or background error;
surface secondary status separately when the product requires it.

Prefer an inline IIFE with sequential early returns. Avoid ternary expressions
for conditional rendering in JSX; never build nested or chained render
ternaries. They quickly obscure branch priority and turn JSX into an unreadable
conditional tree. Do not scatter conditionals that can overlap or render
contradictory states.

```tsx
{(() => {
  const hasUsableData = query.data !== undefined

  if (!hasUsableData && query.isPending) return <ListSkeleton />
  if (!hasUsableData && query.isError) return <ErrorState />
  if (!query.data?.items.length) return <EmptyState />
  return <List items={query.data.items} />
})()}
```

Render shared chrome such as the header, title, and primary action once outside
the waterfall. Give separate regions separate waterfalls when they can load or
fail independently.

## Render-Prop Data-Loading Components (abstract-requesting)

Consider a thin render-prop requesting component when referenced entities are
loaded repeatedly across UI contexts or direct request wiring would clutter
their consumers. Let it accept the entity identity, call the existing query
options through the shared data-fetching client, and expose the query result to
the render prop. Keep loading, error, empty, and presentation decisions inline
at the call site:

```tsx
<EntityById id={id}>
  {({ data, isPending, isError }) => {
    if (data === undefined && isPending) return <Skeleton />
    if (data === undefined && isError) {
      return <UiAlert>Unable to load</UiAlert>
    }
    if (data === undefined) return null
    return <EntityView entity={data} />
  }}
</EntityById>
```

Do not create one reflexively for every entity or embed presentation policy
inside it. Place it at the nearest common owner of its real consumers according
to **file-structure**.

The render-prop boundary improves declarative composition, not network
performance by itself. Query caching, deduplication, key factories, batching,
and request balancing remain responsibilities of the shared data layer → see
**api-integration**.

## Cross-References

- Route/page contracts, layouts, params, and navigation → **routing**.
- Physical file placement, visibility, and ownership boundaries →
  **file-structure**.
- Form state, `Controller` bindings, and validation → **forms**.
- Query and mutation options, keys, cache updates, invalidation, batching, and
  request balancing → **api-integration**.
- Durable client state, selectors, persistence, and external-store
  subscriptions → **state-management**.
- User-facing labels, placeholders, accessibility text, and messages when the
  application uses i18n → **localization**.
- Error propagation, reporting, retry, and recovery boundaries →
  **error-handling**.
- Error, success, warning, fallback, and recovery presentation →
  **user-feedback**.
- Structured diagnostics and transports → **logging**.
- Lint, formatting, typecheck, and build verification → **code-quality**.
