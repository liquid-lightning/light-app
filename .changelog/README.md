# Change Entries

`entries/` holds one Markdown file per user-facing change. Release notes are
computed from them — see
[releasing.md](../apps/mobile/docs/releasing.md#release-notes).

```md
---
type: added # added | changed | fixed | security | removed | internal
fixes: other-id # optional: id of the entry this fixes
---

Release note text: a full sentence from the user's point of view.
```

Rules:

- The file name (without `.md`) is the entry id: lowercase letters, digits,
  single dashes.
- Entries are never moved or archived; release notes are computed by comparing
  the entries at two points.
- Delete an entry only when its change is reverted.
- Only `.md` entry files belong in `entries/`.
