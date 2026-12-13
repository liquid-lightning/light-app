import { afterAll, beforeAll, test } from 'bun:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { $ } from 'bun'

import { ENTRIES_DIR, releaseNotes, renderMarkdown, serializeEntry, type Entry } from './notes.ts'
import { parseReleases } from './versions.ts'

let repo = ''

async function git(...args: string[]): Promise<string> {
  return (await $`git ${args}`.cwd(repo).text()).trim()
}

function writeEntry(id: string, entry: Omit<Entry, 'id'>) {
  mkdirSync(path.join(repo, ENTRIES_DIR), { recursive: true })
  writeFileSync(path.join(repo, ENTRIES_DIR, `${id}.md`), serializeEntry(entry))
}

async function commit(message: string): Promise<string> {
  await git('add', '--all')
  await git('commit', '--quiet', '--allow-empty', '-m', message)
  return git('rev-parse', 'HEAD')
}

async function notesOf(tag: string) {
  const all = parseReleases((await git('tag', '--list')).split('\n'))
  const notes = await releaseNotes(
    all,
    all.find(r => r.tag === tag)!,
    repo,
  )
  return {
    entries: notes.entries.map(e => `${e.type}:${e.id}:${e.text}`),
    reverted: notes.reverted.map(e => e.id),
    previous: notes.previous?.tag ?? null,
  }
}

// main: c0 legacy 0.2.19 (no entries)
//       c1 +feature +bugfix                                  → 26.12.0-canary.1
//       c2 +feature-fix (fixes feature) +refactor (internal) → 26.12.0-canary.2
//       c3 −bugfix (reverted), feature reworded              → 26.12.0-rc.1, 26.12.1-canary.1
// Stable 26.12.0 is a squash of c3 whose only parent is c0: no shared history.
//       c4 +cleanup (internal)                               → 26.12.1-canary.2
beforeAll(async () => {
  repo = mkdtempSync(path.join(tmpdir(), 'release-notes-'))
  await git('init', '--quiet', '--initial-branch=main')
  for (const [key, value] of [
    ['user.email', 't@example.com'],
    ['user.name', 'T'],
    ['commit.gpgSign', 'false'],
    ['tag.gpgSign', 'false'],
  ]) {
    await git('config', key, value)
  }

  const c0 = await commit('legacy')
  await git('tag', '0.2.19', c0)

  writeEntry('feature', { type: 'added', text: 'Added a feature.' })
  writeEntry('bugfix', { type: 'fixed', text: 'Fixed a bug.' })
  await git('tag', '26.12.0-canary.1', await commit('c1'))

  writeEntry('feature-fix', { type: 'fixed', fixes: 'feature', text: 'Fixed the new feature.' })
  writeEntry('refactor', { type: 'internal', text: 'Refactored internals.' })
  await git('tag', '26.12.0-canary.2', await commit('c2'))

  rmSync(path.join(repo, ENTRIES_DIR, 'bugfix.md'))
  writeEntry('feature', { type: 'added', text: 'Added a feature, reworded.' })
  const c3 = await commit('c3')
  await git('tag', '26.12.0-rc.1', c3)
  await git('tag', '26.12.1-canary.1', c3)
  await git('tag', '26.12.0', await git('commit-tree', `${c3}^{tree}`, '-p', c0, '-m', 'squash'))

  writeEntry('cleanup', { type: 'internal', text: 'Cleaned up.' })
  await git('tag', '26.12.1-canary.2', await commit('c4'))
})

afterAll(() => rmSync(repo, { recursive: true, force: true }))

test('canary notes: only entries new since the previous canary, internal hidden', async () => {
  assert.deepEqual(await notesOf('26.12.0-canary.2'), {
    entries: ['fixed:feature-fix:Fixed the new feature.'],
    reverted: [],
    previous: '26.12.0-canary.1',
  })
})

test('an entry deleted before release is reverted in the next prerelease', async () => {
  assert.deepEqual((await notesOf('26.12.1-canary.1')).reverted, ['bugfix'])
})

test('the first rc lists the whole cycle with the current wording', async () => {
  assert.deepEqual((await notesOf('26.12.0-rc.1')).entries, [
    'added:feature:Added a feature, reworded.',
    'fixed:feature-fix:Fixed the new feature.',
  ])
})

test('stable notes ignore history and hide fixes of features shipping with them', async () => {
  assert.deepEqual(await notesOf('26.12.0'), {
    entries: ['added:feature:Added a feature, reworded.'],
    reverted: [],
    previous: '0.2.19',
  })
})

test('a release with only internal changes gets the generic note', async () => {
  assert.deepEqual((await notesOf('26.12.1-canary.2')).entries, [
    'fixed:maintenance:Bug fixes and performance improvements.',
  ])
})

test('markdown: sections in display order, multi-line notes indented', () => {
  const entry = (type: Entry['type'], text: string): Entry => ({ id: text, type, text })
  assert.equal(
    renderMarkdown({
      entries: [entry('security', 'Patched.'), entry('fixed', 'Fixed.\nDetail.')],
      reverted: [entry('added', 'Pulled.')],
    }),
    '### Fixed\n\n- Fixed.\n  Detail.\n\n### Security\n\n- Patched.\n\n### Reverted\n\n- Pulled.',
  )
  assert.equal(renderMarkdown({ entries: [], reverted: [] }), 'No user-facing changes.')
})
