---
name: changelog
description: Use when an app-facing change might need a changelog entry, when `bun run release check` reports a missing one, when choosing an entry type (added/changed/fixed/security/removed/internal) or wording a release note, when reverting a change that has an entry, or when previewing release notes or comparing channels (canary, rc, stable). This repo gates app-facing pull requests on a Markdown entry under `.changelog/entries/`, so after app-facing work run the check — and if an entry is missing, confirm the type and wording with the user before adding it.
---

# Changelog

This repo records every user-facing change as an **entry**: one Markdown file under
`.changelog/entries/<id>.md`. Entries are never moved or archived; release notes for any
two points (two release tags, or a tag and the working tree) are computed by comparing
the entries at both points. CI runs `bun run release check` and fails an app-facing
pull request that adds, edits, or deletes no entry.

`bun run release` without arguments opens an interactive menu for people. As an agent,
always use the subcommands below with flags — the menu needs a terminal.

## Workflow: detect, then ask

Don't guess whether an entry is needed or silently invent one — **let the script
decide, and bring the user in when it's missing**:

1. **Detect.** After app-facing work, or before opening the pull request, run:

   ```bash
   bun run release check --compare-with origin/main
   ```

   It passes when no entry is needed (no app-facing change) or the branch already
   changes one. It also fails on any invalid entry in the tree.

2. **If it reports a missing entry**, **ask the user** which type it is and how the
   note should read — don't choose the type yourself and don't default to `internal`.
   The text becomes a public release note, so it's the user's call.

3. **Add it** with the type the user picked (below).

App-facing: `apps/`, `packages/`, `patches/`,
`package.json`, `bun.lock`. Markdown files and `.eas/` workflows are exempt.

## Add an entry

```bash
bun run release add --type <type> --message "..." [--id <slug>] [--fixes <id>]
```

| Impact | Type |
| --- | --- |
| New feature or capability | `added` |
| Change to existing behavior or UI | `changed` |
| Bug fix | `fixed` |
| Security fix or hardening | `security` |
| Removed feature | `removed` |
| No user-facing effect (never published) | `internal` |

- The id (file name) defaults to the branch name; pass `--id <slug>` for a clearer one.
- A fix of a change that has its own entry and has not reached stable yet: add
  `--fixes <that-id>`. Stable notes then hide the fix (stable users never saw the bug);
  canary and rc notes still show it.
- **Reverting a change?** Delete its entry in the same pull request instead of adding
  one. That satisfies the check and shows up as "Reverted" in the next prerelease.

### Wording the message

The message **is** the public release note: a full sentence from the user's point of
view describing what changed and why it matters — not the implementation.

- Good: `Added biometric unlock on the sign-in screen.`
- Good: `Fixed login loop after an expired session.`
- Avoid: `fix bug`, `refactor AuthStore`, `update component`.

## The entry file (if you hand-edit)

```md
---
type: fixed
fixes: biometric-unlock
---
Fixed biometric unlock failing after the device passcode changed.
```

`type` is required; `fixes` is optional and must be another entry's id; the body is the
note (Markdown, may span lines). Reword or retype in place at any time — notes always
use the current text.

## Preview and compare

```bash
bun run release diff stable worktree   # what the next stable would list
bun run release diff canary worktree   # on main, not yet in a canary
bun run release diff rc canary         # in canary, not yet in an rc
bun run release diff stable rc         # in the rc, not yet in stable
bun run release notes <tag>            # notes of one release
```

## Releases (a maintainer does this)

Versions are CalVer (`YY.M.MICRO`, `-canary.N`, `-rc.N`). A maintainer creates the tag
on `main`, `staging`, or `production` and starts its build with `bun run release build`.
Never create release tags or start release builds as part of a change. Full flow:
`apps/mobile/docs/releasing.md`.

## Notes

- `release add` only creates the file; it never touches git. Include it with the rest
  of your change rather than letting it slip out of the diff.
