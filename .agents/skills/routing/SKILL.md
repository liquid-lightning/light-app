---
name: routing
description: Use whenever work adds, changes, moves, debugs, or reviews application routes, route or page directories, URL paths, path or search params, navigation, redirects, layouts, guards, loaders, route-tree composition, deep-link mapping, not-found behavior, or routed test harnesses. Also use when deciding where a route or page belongs, even if the requested change is described only as a file move or a new screen.
---

# Routing

This project uses **Expo Router**: a file-based router where the filesystem is
the route tree. Model navigation as one explicit tree, and keep the URL
contract, the page implementation, and the shared layout chrome separated so
each has one owner and the import graph stays acyclic.

## Inspect The Existing Router First

Before changing routes:

1. Find the root layout, the top-level branches, the guards, and the not-found
   route.
2. Trace the concrete parent chain of the affected page, including any groups
   that contribute no URL segment.
3. Inspect how the project reads params, loads route data, and builds links.
4. Check the deep-link surface (`+native-intent.tsx`) and any static redirects
   declared in the `expo-router` config plugin.
5. Preserve the local convention unless this task explicitly migrates it.

Filenames are the route declaration here, so directory names *are* meaningful —
but a file's location tells you its URL, not what it renders. Open the file.

## Keep Routes And Pages In Two Mirrored Trees

The single most important rule in this project. `src/app/` owns URLs. `src/app-screens/`
owns implementations. They mirror each other:

```text
src/
├── app/                          # route tree: URL shape only
│   ├── _layout.tsx               # root layout, providers, global config
│   ├── +not-found.tsx
│   ├── +native-intent.tsx        # deep-link transport
│   ├── (app)/                    # pathless group: the authenticated shell
│   │   ├── _layout.tsx           # tab navigator
│   │   ├── index.tsx             # re-export only
│   │   └── profile.tsx           # re-export only
│   └── auth/                     # owns the real /auth segment
│       ├── _layout.tsx
│       └── sign-up.tsx
└── app-screens/                  # implementations, sorted next to app/
    ├── app/
    │   ├── components/           # shared across the whole app branch
    │   └── screens/
    │       ├── Home/index.tsx
    │       └── Profile/
    │           ├── index.tsx
    │           └── components/   # private to profile
    └── auth/
        └── screens/
            └── SignUp/index.tsx
```

A route file under `src/app/` contains **only** one of:

- a re-export of its page: `export { default } from '@/app-screens/app/screens/Home'`;
- a layout (`_layout.tsx`) rendering a navigator and shared chrome;
- a framework hook (`+not-found.tsx`, `+native-intent.tsx`), which may be
  implemented in place because it is not a page.

Never put page implementation in `src/app/`. Two reasons, both practical: URL
syntax makes bad module names (`[id].tsx`, `(group)/index.tsx` say nothing about
what renders), and a route tree you can read top-to-bottom as pure URL shape is
the thing that makes navigation reviewable.

`src/app/` mirrors *ownership*, not spelling. `src/app/(app)/profile.tsx` maps to
`src/app-screens/app/screens/Profile/`. The group parentheses and the `.tsx` leaf shape
belong to the router; the page directory belongs to the page.

## Treat URLs As Resource Contracts

- Use stable, resourceful paths: `/projects` and `/projects/[projectId]`.
- Put resource identity in path params.
- Put filters, sorting, tabs, pagination, and view options in search params.
- Keep transient component state out of the URL only when it has no navigation,
  sharing, refresh, or history meaning.
- Treat import/export formats and persisted files as data contracts, not routes.
- Define redirects deliberately; do not use them to conceal an incoherent tree.

## Use Three Deliberate Directory Shapes

### Layout or guard branch

Use a directory with a `_layout.tsx` when descendants share a layout, a guard,
or a URL segment:

```text
src/app/(app)/projects/           # route tree
├── _layout.tsx                   # ProjectsLayout
├── index.tsx                     # → List
└── [projectId]/
    ├── _layout.tsx               # ProjectLayout
    ├── index.tsx                 # → redirect, or Overview
    ├── overview.tsx
    └── workspace.tsx

src/app-screens/app/screens/Projects/   # implementations
├── components/                   # shared across the projects branch
└── screens/
    ├── List/index.tsx
    └── Item/
        ├── components/           # shared across one project's screens
        ├── Overview/index.tsx
        └── Workspace/index.tsx
```

`projects/_layout.tsx` is a layout because `index` and `[projectId]` are its
route children. `[projectId]/_layout.tsx` repeats the role one level deeper.
The pattern is recursive: any leaf becomes a layout boundary the moment it gains
real child routes.

Screen directories under `src/app-screens/` are **PascalCase**, named after the
component they export — they hold components, and the rest of `src/` already
names component directories that way. Route files under `src/app/` stay
kebab-case because they are the URL: `src/app/auth/sign-up.tsx` maps to
`src/app-screens/auth/screens/SignUp/`.

Use contextual page names inside an established owner. `Projects/screens/Item`
means the selected project; keep `ProjectItem` for a list row component and
`projectId` for the route param. Name rendered components by UI role:
`ProjectsLayout`, `ProjectListPage`, `ProjectLayout`, `ProjectOverviewPage`.

### Page with direct subpages

When a page is not a collection and has no selected-id level, omit the
artificial `List` and `Item` layers — `src/app/(app)/project/` with
`_layout.tsx`, `index.tsx`, `overview.tsx`, `settings.tsx`.

Define what happens at `/project` explicitly. It may redirect to any existing
child, but there is no universal default: choose the destination from the
product's business logic, never from file order. Keep the decision visible in
`index.tsx` as a `<Redirect href>`, or as a named forwarder component when the
choice needs hooks or state. Keep the layout focused on shared chrome.

### Terminal page without subpages

A leaf is a single route file re-exporting a single page directory. It has no
`_layout.tsx` and no children. Private components, hooks, and schemas go inward
under the page boundary in `src/app-screens/` per **file-structure**:

```text
src/app-screens/app/screens/Projects/screens/Item/Overview/
├── index.tsx
└── components/
    ├── ProjectSummary.tsx
    └── ActivityPanel/
        ├── index.tsx
        └── components/ActivityRow.tsx
```

`routing` owns the page boundary. **file-structure** owns everything inside it:
place each component at the narrowest boundary containing all of its consumers,
recursively.

### Structural group without a URL segment

When siblings need grouping but share no URL segment, use a group directory —
parentheses mean "organize without contributing to the path":

```text
src/app/auth/(password-recovery)/
├── request-reset.tsx
└── reset-password.tsx
```

Both resolve to `/auth/request-reset` and `/auth/reset-password`. A group may
carry its own `_layout.tsx` when the siblings share chrome, and may be omitted
entirely when they share nothing. A directory is not entitled to a URL segment
merely because it exists — and equally, do not invent a wrapper segment just to
group files.

## Separate Declaration, Rendering, And Composition

Each file has one job. Expo Router assigns some of these jobs to the filesystem
rather than to a module, which is the main difference from a code-defined router:

| Job | Owner |
| --- | --- |
| Route declaration (path, params) | the file's **path** under `src/app/` |
| Tree composition | directory **nesting** — implicit, never hand-written |
| Layout + shared chrome | `_layout.tsx` rendering a navigator |
| Page rendering | `src/app-screens/**/index.tsx`, re-exported by the route file |
| Global router config | `src/app/_layout.tsx` |

Consequences worth stating, because they are easy to get wrong:

- There is no route-tree module to import or assemble. If you find yourself
  wanting one, the nesting is wrong.
- A layout never enumerates its children's paths. It renders a navigator and
  lets the filesystem supply the screens. Declaring `<Stack.Screen name>` is for
  per-screen *options*, not for registration.
- Page components never import route files. Data flows down from the layout or
  in through params.

## Put Behavior At The Narrowest Route Boundary

- Put a guard on the nearest `_layout.tsx` whose entire subtree shares the rule.
  Prefer `<Stack.Protected guard={...}>` where the navigator supports it, and
  `<Redirect href>` where the decision is a plain branch.
- Put data loading on the route that owns the navigation dependency. Reuse the
  project's existing query definitions and cache rather than building a second
  fetch or cache policy at a route boundary.
- Put a param schema beside the leaf that reads it. When siblings share one
  contract, put it in a small module at their nearest shared boundary in
  `src/app-screens/`.
- Put a provider on the narrowest layout whose subtree actually needs it, not
  reflexively at the root. A branch layout is the right owner for anything
  scoped to that branch — a GPU device shared by a list and its detail screen,
  a feature's context, a navigator-wide theme. Only genuinely app-wide
  providers and router configuration belong in `src/app/_layout.tsx`.
  This matters more than it looks during shared-element transitions, where two
  sibling screens are mounted at once and a per-screen provider silently
  becomes two.
- Reuse the project's established error, auth, preload, and redirect flows. Do
  not invent a parallel routing policy inside one page.

## Read Route State Through The Route Contract

`typedRoutes` is enabled, so params are typed by route path. Prefer the typed
form over an untyped destructure:

```tsx
const { projectId } = useLocalSearchParams<'/projects/[projectId]'>()
```

- Prefer `useLocalSearchParams` — it resolves against the *focused* route and
  does not re-render when an unrelated screen changes params.
- Use `useGlobalSearchParams` only for genuinely route-agnostic work such as
  analytics, and accept that it updates while the screen is unfocused.
- Expo Router merges path params and query params into one object. That is a
  reading convenience, not permission to blur the URL design rule above.
- Validate params arriving from deep links as untrusted input. Params are always
  strings or string arrays; coerce deliberately.

A group contributes to the route's identity without contributing a URL segment,
so a visible path does not uniquely determine a file. Never hand-write a route
id or cast to reach a param.

## Navigate Semantically

- Use `Link` for user-initiated navigation so accessibility, history, and
  platform gestures stay intact.
- Use `router.push` / `router.replace` / `router.back` for event outcomes and
  side-effect redirects: successful submission, auth changes, guard resolution.
- Build destinations as typed `Href` values with a params object. Do not
  concatenate URL strings.
- Keep tab and header navigation entries separate from route registration. A
  valid route does not automatically belong in primary navigation.
- Map platform deep links into the same route contracts. Keep transport and
  OS-event handling in `+native-intent.tsx`; do not grow a second navigation
  tree beside the filesystem one.

### Shared-element transitions

Transition configuration — spec, interpolator, gesture direction — belongs on
the `_layout.tsx` that owns the screens being moved between, alongside the rest
of that branch's chrome. It is navigator configuration, not page behaviour.

Give the matched element the id the URL already carries. A resource route has
identity in its path param, so `/effects/[effectId]` needs no second
`sharedBoundTag` parameter to pair the two ends of the animation — reusing the
resource id keeps the query string clean and makes the pairing self-evident.

**This is the one place the `Link` rule above yields.** A shared-element library
measures the source geometry from the element that was pressed, so the boundary
has to be the trigger:

```tsx
<Transition.Boundary id={effect.id} onPress={() => router.push({ … })}>
```

That costs what `Link` would have given: accessibility semantics, long-press
preview, and modifier-click handling on web. Accept it only for the element that
is actually animating, keep every other navigation on `Link`, and revisit if the
library grows a way to compose the two.

## Preserve Real Routes In Tests

Pages that read route-owned params need an active match with the same parent
chain, groups included. A flat harness around the component is insufficient.

Use `renderRouter` from `expo-router/testing-library` with an in-memory file map
that reproduces the production path, including group directories. Do not weaken
production typing or add fallback params merely to make a test render.

## Verify The Contract

After a routing change:

1. Search for stale paths, imports, links, redirects, deep-link mappings, and
   navigation entries.
2. Typecheck, and confirm the generated route types actually regenerated —
   `typedRoutes` output is stale until the dev server re-runs.
3. Exercise direct entry, back/forward history, links, and programmatic
   redirects on a device, not only on web.
4. Verify valid and invalid params, guards, and not-found behavior.
5. Run the repository's required lint, typecheck, and tests.

Read [references/expo-router.md](references/expo-router.md) for concrete
patterns: group semantics, layout shapes, typed params and `Href`, guards,
redirects, and deep-link handling.

## Skill Boundaries

- Route data queries and cache ownership → **api-integration**.
- Page and layout component implementation → **components**.
- Non-routing placement inside a page boundary → **file-structure**.
