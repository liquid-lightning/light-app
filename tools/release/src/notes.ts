// Change entries and release notes.
//
// One Markdown file per user-facing change in `.changelog/entries/<id>.md`:
//
//   ---
//   type: fixed
//   fixes: other-entry-id   # optional
//   ---
//   Fixed login loop after an expired session.
//
// Entries are never moved, so notes are a diff of two snapshots by entry id:
// notes(A, B) = entries(B) − entries(A). Comparing trees instead of walking
// history keeps it correct however commits reached a branch.

import { readdir } from 'node:fs/promises'
import path from 'node:path'

import { $ } from 'bun'

import { previous, type Release } from './versions.ts'

export const ENTRIES_DIR = '.changelog/entries'
/** Pseudo-ref: the checked-out files, uncommitted entries included. */
export const WORKTREE = 'worktree'
export const ENTRY_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
/** Display order; `internal` is never published. */
export const PUBLIC_TYPES = ['added', 'changed', 'fixed', 'security', 'removed'] as const
export const ENTRY_TYPES = [...PUBLIC_TYPES, 'internal'] as const
const TITLES = {
  added: 'Added',
  changed: 'Changed',
  fixed: 'Fixed',
  security: 'Security',
  removed: 'Removed',
}

export type EntryType = (typeof ENTRY_TYPES)[number]
export interface Entry {
  id: string
  type: EntryType
  fixes?: string
  text: string
}
export interface Notes {
  entries: Entry[]
  reverted: Entry[]
}

export function parseEntry(id: string, source: string): Entry {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(source)
  const meta = match ? (Bun.YAML.parse(match[1]) as Record<string, unknown> | null) : null
  const type = meta?.type as EntryType
  // YAML reads an all-digit id as a number.
  const fixes = meta?.fixes == null ? undefined : String(meta.fixes as string | number)
  const text = match?.[2].trim() ?? ''

  if (
    !ENTRY_ID.test(id) ||
    !ENTRY_TYPES.includes(type) ||
    !text ||
    (fixes && !ENTRY_ID.test(fixes))
  ) {
    throw new Error(
      `${ENTRIES_DIR}/${id}.md is invalid: the name must be a lowercase slug, the frontmatter needs "type: ${ENTRY_TYPES.join('|')}" (optional "fixes: <entry id>"), and the note text must not be empty.`,
    )
  }

  return { id, type, fixes, text }
}

export function serializeEntry({ type, fixes, text }: Omit<Entry, 'id'>): string {
  return `---\ntype: ${type}\n${fixes ? `fixes: ${fixes}\n` : ''}---\n${text.trim()}\n`
}

/** Entry ids at a git ref or in the working tree. */
export async function entryIds(ref: string, cwd = process.cwd()): Promise<string[]> {
  const names =
    ref === WORKTREE
      ? await readdir(path.join(cwd, ENTRIES_DIR)).catch(() => [])
      : (await $`git ls-tree --name-only ${ref} -- ${ENTRIES_DIR}/`.cwd(cwd).text()).split('\n')

  return names
    .map(name => path.basename(name))
    .filter(name => name.endsWith('.md'))
    .map(name => name.slice(0, -3))
}

export async function readEntry(ref: string, id: string, cwd = process.cwd()): Promise<Entry> {
  const file = `${ENTRIES_DIR}/${id}.md`
  const source =
    ref === WORKTREE
      ? await Bun.file(path.join(cwd, file)).text()
      : await $`git show ${`${ref}:${file}`}`.cwd(cwd).text()

  return parseEntry(id, source)
}

const byTypeThenId = (a: Entry, b: Entry) =>
  ENTRY_TYPES.indexOf(a.type) - ENTRY_TYPES.indexOf(b.type) || a.id.localeCompare(b.id)

/**
 * Entries in `to` but not in `from` (text read at `to`), and for prereleases
 * entries deleted since `from` (reverted). Stable notes drop entries that fix a
 * change shipping for the first time in the same release.
 */
export async function notesBetween(
  from: string | null,
  to: string,
  { stable, cwd = process.cwd() }: { stable: boolean; cwd?: string },
): Promise<Notes> {
  const before = new Set(from ? await entryIds(from, cwd) : [])
  const after = new Set(await entryIds(to, cwd))
  const added = [...after].filter(id => !before.has(id))
  const removed = stable || !from ? [] : [...before].filter(id => !after.has(id))

  const entries = (await Promise.all(added.map(id => readEntry(to, id, cwd))))
    .filter(entry => entry.type !== 'internal')
    .filter(entry => !(stable && entry.fixes && after.has(entry.fixes) && !before.has(entry.fixes)))
  const reverted = (await Promise.all(removed.map(id => readEntry(from!, id, cwd)))).filter(
    entry => entry.type !== 'internal',
  )

  return {
    entries: entries.sort(byTypeThenId),
    reverted: reverted.sort(byTypeThenId),
  }
}

/**
 * Stands in for the notes of a release whose changes are all internal, so no
 * published release looks empty.
 */
export const MAINTENANCE_ENTRY: Entry = {
  id: 'maintenance',
  type: 'fixed',
  text: 'Bug fixes and performance improvements.',
}

/** Notes of a release against the previous release of its channel. */
export async function releaseNotes(
  releases: Release[],
  release: Release,
  cwd = process.cwd(),
): Promise<Notes & { previous: Release | null }> {
  const before = previous(releases, release)
  const notes = await notesBetween(before?.tag ?? null, release.tag, {
    stable: release.channel === 'stable',
    cwd,
  })
  const isEmpty = notes.entries.length === 0 && notes.reverted.length === 0

  return {
    entries: isEmpty ? [MAINTENANCE_ENTRY] : notes.entries,
    reverted: notes.reverted,
    previous: before,
  }
}

export function renderMarkdown({ entries, reverted }: Notes): string {
  const item = (entry: Entry) => `- ${entry.text.replaceAll('\n', '\n  ')}`
  const sections = PUBLIC_TYPES.map(
    type => [TITLES[type], entries.filter(e => e.type === type)] as const,
  )
  sections.push(['Reverted', reverted] as const)

  return (
    sections
      .filter(([, items]) => items.length > 0)
      .map(([title, items]) => `### ${title}\n\n${items.map(item).join('\n')}`)
      .join('\n\n') || 'No user-facing changes.'
  )
}
