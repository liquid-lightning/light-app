#!/usr/bin/env bun
// Change entries, release notes, and starting a release build.
// `bun run release` opens a menu; `bun run release --help` lists the commands.
//
// Git is only read: the tool never stages, commits, tags, fetches, or pushes.

import { existsSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'

import * as p from '@clack/prompts'
import { $ } from 'bun'

import {
  ENTRIES_DIR,
  ENTRY_ID,
  ENTRY_TYPES,
  entryIds,
  type EntryType,
  type Notes,
  notesBetween,
  readEntry,
  releaseNotes,
  renderMarkdown,
  serializeEntry,
  WORKTREE,
} from './notes.ts'
import {
  type Channel,
  latest,
  nextCanary,
  nextRc,
  nextStable,
  parseRelease,
  parseReleases,
  type Release,
} from './versions.ts'

const ROOT = path.resolve(import.meta.dir, '../../..')
const APP_DIR = path.join(ROOT, 'apps/mobile')
const WORKFLOW = '.eas/workflows/build-release.yml'
/** App Store Connect's limit for "What to Test". */
const TESTFLIGHT_NOTES_LIMIT = 4000

const CHANNEL_BRANCH: Record<Channel, string> = {
  canary: 'master',
  rc: 'staging',
  stable: 'production',
}
/** EAS build profiles (= APP_ENV = update channel) a release of a channel ships to. */
const CHANNEL_PROFILES: Record<Channel, string[]> = {
  canary: ['dev'],
  rc: ['staging'],
  stable: ['production'],
}
const TYPE_HINTS: Record<EntryType, string> = {
  added: 'new feature or capability',
  changed: 'change to existing behavior or UI',
  fixed: 'bug fix',
  security: 'security fix or hardening',
  removed: 'removed feature',
  internal: 'no user-facing effect; never published',
}

/** Files that end up in the shipped app; docs, CI, and dev tools do not. */
function isAppFacing(file: string): boolean {
  if (file.endsWith('.md') || file.includes('/.eas/')) return false
  return /^(apps|packages|patches)\//.test(file) || ['package.json', 'bun.lock'].includes(file)
}

const USAGE = `Usage: bun run release [command]

Without a command, opens a menu for everything below.

Entries:
  add --type <${ENTRY_TYPES.join('|')}> --message <text> [--id <slug>] [--fixes <id>]
  check [--compare-with <ref>]        validate entries; fail app-facing changes without one
                                      (default: the remote's master)

Notes (points: canary | rc | stable = latest tag of the channel, worktree, or any git ref):
  diff [from=canary] [to=worktree] [--json]
  notes <tag> [--json]                a release vs the previous release of its channel

Releases:
  next                                suggested next tag per branch
  build <tag> [--dry-run]             publish the GitHub release of the checked-out tag
                                      and start its EAS build workflow per environment`

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    type: { type: 'string' },
    message: { type: 'string' },
    id: { type: 'string' },
    fixes: { type: 'string' },
    'compare-with': { type: 'string' },
    json: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
})
const [command, ...args] = positionals

$.cwd(ROOT)

/** The clone's remote: `origin` in CI, whatever the clone calls it elsewhere. */
async function remoteName(): Promise<string> {
  const remotes = (await $`git remote`.text()).trim().split('\n')
  return remotes.includes('origin') ? 'origin' : remotes[0]
}

async function releases(): Promise<Release[]> {
  return parseReleases((await $`git tag --list`.text()).split('\n'))
}

async function requireTag(tag: string | undefined): Promise<{ all: Release[]; release: Release }> {
  const all = await releases()
  const release = all.find(r => r.tag === tag)
  if (!release) {
    throw new Error(`"${tag ?? ''}" is not an existing release tag (YY.M.MICRO[-canary.N|-rc.N]).`)
  }

  return { all, release }
}

// ── Entries ──────────────────────────────────────────────────────────────────

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .split('-')
    .filter(Boolean)
    .slice(0, 6)
    .join('-')

const entryFile = (id: string) => `${ENTRIES_DIR}/${id}.md`

/** Default id: the branch name, or the message on long-lived branches. */
async function defaultEntryId(message: string): Promise<string> {
  const branch = (await $`git rev-parse --abbrev-ref HEAD`.text()).trim()
  const base = ['HEAD', ...Object.values(CHANNEL_BRANCH)].includes(branch)
    ? slug(message)
    : slug(branch.split('/').at(-1)!)

  let id = base
  for (let n = 2; existsSync(path.join(ROOT, entryFile(id))); n++) id = `${base}-${n}`
  return id
}

function entryIdError(id: string): string | undefined {
  if (!ENTRY_ID.test(id)) return `"${id}" is not a valid entry id (lowercase slug).`
  if (existsSync(path.join(ROOT, entryFile(id)))) return `${entryFile(id)} already exists.`
}

async function addEntry(entry: {
  type: EntryType
  message: string
  id: string
  fixes?: string
}): Promise<string> {
  const error = entryIdError(entry.id)
  if (error) throw new Error(error)

  const file = entryFile(entry.id)
  await Bun.write(
    path.join(ROOT, file),
    serializeEntry({ type: entry.type, fixes: entry.fixes, text: entry.message }),
  )
  return file
}

// ── Notes ────────────────────────────────────────────────────────────────────

/** Notes between two points; a channel without releases yet means the start. */
async function diffNotes(
  fromPoint: string,
  toPoint: string,
): Promise<{ from: string | null; to: string; notes: Notes }> {
  const all = await releases()
  const resolve = (point: string) =>
    point === 'canary' || point === 'rc' || point === 'stable'
      ? (latest(all, point)?.tag ?? null)
      : point
  const [from, to] = [resolve(fromPoint), resolve(toPoint)]
  if (!to) throw new Error(`There is no ${toPoint} release yet.`)

  const notes = await notesBetween(from, to, {
    stable: parseRelease(from ?? '')?.channel === 'stable',
    cwd: ROOT,
  })
  return { from, to, notes }
}

async function nextTags(): Promise<string> {
  const all = await releases()
  const now = new Date()

  return [
    `master     → ${nextCanary(all, now)}`,
    `staging    → ${nextRc(all, now)}`,
    `production → ${nextStable(all) ?? '(cut an rc first)'}`,
  ].join('\n')
}

// ── Release build ────────────────────────────────────────────────────────────

interface PreparedBuild {
  release: Release
  previous: Release | null
  markdown: string
  profiles: string[]
}

/** Checks the tag and computes its notes; changes nothing. */
async function prepareBuild(tag: string | undefined): Promise<PreparedBuild> {
  const { all, release } = await requireTag(tag)

  // EAS uploads the working tree as it is, so it must be exactly the tag.
  const head = (await $`git rev-parse HEAD`.text()).trim()
  const tagged = (await $`git rev-parse ${`${release.tag}^{commit}`}`.text()).trim()
  if (head !== tagged) throw new Error(`Check out the tag first: git checkout ${release.tag}`)
  if ((await $`git status --porcelain`.text()).trim()) {
    throw new Error(
      'The working tree has changes, and EAS would upload them. Commit, stash, or remove them first.',
    )
  }

  // The tag's commit must be on its channel's branch, and the tag must be the
  // channel's newest: an older one would send its channel backwards.
  const branch = CHANNEL_BRANCH[release.channel]
  const remote = await remoteName()
  const remoteHead = (await $`git ls-remote --heads ${remote} ${branch}`.nothrow().quiet().text())
    .split('\t')[0]
    .trim()
  if (!remoteHead) {
    throw new Error(
      `${release.tag} must be on ${branch}, but ${remote} has no ${branch} branch yet.`,
    )
  }
  if ((await $`git cat-file -e ${`${remoteHead}^{commit}`}`.nothrow().quiet()).exitCode !== 0) {
    throw new Error(`${remote}/${branch} has commits this clone lacks. Run git fetch first.`)
  }
  const onBranch = await $`git merge-base --is-ancestor ${release.tag} ${remoteHead}`
    .nothrow()
    .quiet()
  if (onBranch.exitCode !== 0) {
    throw new Error(`${release.tag} must be on ${branch}, but its commit is not.`)
  }
  const newest = latest(all, release.channel)!
  if (newest.tag !== release.tag) {
    throw new Error(
      `${newest.tag} already exists, so ${release.tag} would send the ${release.channel} channel backwards.`,
    )
  }

  const notes = await releaseNotes(all, release, ROOT)
  return {
    release,
    previous: notes.previous,
    markdown: renderMarkdown(notes),
    profiles: CHANNEL_PROFILES[release.channel],
  }
}

/** Runs a command, or only prints it with --dry-run. */
async function run(argv: string[], { cwd = ROOT, input = '' } = {}): Promise<void> {
  if (flags['dry-run']) {
    console.log(`[dry run] (cd ${path.relative(ROOT, cwd) || '.'}) ${argv.join(' ')}`)
    if (input) console.log(input.replace(/^/gm, '  │ '))
    return
  }
  await $`${argv} < ${new Response(input)}`.cwd(cwd)
}

/** Creates or updates the GitHub release, then starts one EAS workflow run per environment. */
async function publishBuild({ release, markdown, profiles }: PreparedBuild): Promise<void> {
  const exists = (await $`gh release view ${release.tag}`.nothrow().quiet()).exitCode === 0
  await run(
    exists
      ? ['gh', 'release', 'edit', release.tag, '--notes-file', '-']
      : [
          'gh',
          'release',
          'create',
          release.tag,
          '--verify-tag',
          '--title',
          release.tag,
          '--notes-file',
          '-',
          ...(release.channel === 'stable' ? [] : ['--prerelease']),
        ],
    { input: markdown },
  )

  const testflightNotes =
    markdown.length > TESTFLIGHT_NOTES_LIMIT
      ? `${markdown.slice(0, TESTFLIGHT_NOTES_LIMIT - 1)}…`
      : markdown
  for (const profile of profiles) {
    await run(['eas', 'workflow:run', WORKFLOW, '--non-interactive'], {
      cwd: APP_DIR,
      input: JSON.stringify({ profile, release: release.tag, notes: testflightNotes }),
    })
  }
}

// ── Commands ─────────────────────────────────────────────────────────────────

const commands: Record<string, () => Promise<void>> = {
  async add() {
    const type = flags.type as EntryType
    const message = flags.message?.trim() ?? ''
    if (!ENTRY_TYPES.includes(type)) {
      throw new Error(`--type must be one of ${ENTRY_TYPES.join(', ')}.`)
    }
    if (!message) throw new Error('--message is empty.')
    if (flags.fixes && !(await entryIds(WORKTREE, ROOT)).includes(flags.fixes)) {
      throw new Error(`--fixes "${flags.fixes}" is not an entry in ${ENTRIES_DIR}.`)
    }

    const file = await addEntry({
      type,
      message,
      id: flags.id ?? (await defaultEntryId(message)),
      fixes: flags.fixes,
    })
    console.log(`Created ${file}. Commit it with your change.`)
  },

  async check() {
    const ids = await entryIds(WORKTREE, ROOT)
    const entries = await Promise.all(ids.map(id => readEntry(WORKTREE, id, ROOT)))
    const broken = entries.find(entry => entry.fixes && !ids.includes(entry.fixes))
    if (broken) throw new Error(`${broken.id}.md: "fixes: ${broken.fixes}" is not an entry.`)

    const base = flags['compare-with'] ?? `${await remoteName()}/${CHANNEL_BRANCH.canary}`
    const changed = (await $`git diff --name-only ${`${base}...HEAD`}`.text()).split('\n')
    const entryChanged = changed.some(file => file.startsWith(`${ENTRIES_DIR}/`))
    if (changed.some(isAppFacing) && !entryChanged) {
      throw new Error(
        `App-facing changes since ${base} have no change entry. Add one with "bun run release", or delete the entry of a change you revert.`,
      )
    }

    console.log(
      `${ids.length} entries valid; ${entryChanged ? 'this branch changes entries' : 'no entry needed'}.`,
    )
  },

  async diff() {
    const { from, to, notes } = await diffNotes(args[0] ?? 'canary', args[1] ?? WORKTREE)
    console.log(
      flags.json
        ? JSON.stringify(notes, null, 2)
        : `## ${from ?? 'start'} → ${to}\n\n${renderMarkdown(notes)}`,
    )
  },

  async notes() {
    const { all, release } = await requireTag(args[0])
    const notes = await releaseNotes(all, release, ROOT)

    console.log(
      flags.json
        ? JSON.stringify(notes, null, 2)
        : `## ${release.tag} (since ${notes.previous?.tag ?? 'the start'})\n\n${renderMarkdown(notes)}`,
    )
  },

  async next() {
    console.log(await nextTags())
  },

  async build() {
    const build = await prepareBuild(args[0])
    const rule = '─'.repeat(72)
    console.log(
      `\n${rule}\n${build.release.tag} — notes since ${build.previous?.tag ?? 'the start'}\n${rule}\n\n${build.markdown}\n\n${rule}`,
    )
    await publishBuild(build)
  },
}

// ── Menu ─────────────────────────────────────────────────────────────────────

/** Unwraps a prompt answer; Ctrl+C or Esc leaves the menu. */
async function ask<T>(answer: Promise<T>): Promise<Exclude<T, symbol>> {
  const value = await answer
  if (p.isCancel(value)) {
    p.cancel('Cancelled.')
    process.exit(0)
  }
  return value as Exclude<T, symbol>
}

const menu: Record<string, { label: string; hint: string; run: () => Promise<void> }> = {
  add: {
    label: 'Add a change entry',
    hint: 'one per user-facing change',
    async run() {
      const type = await ask(
        p.select<EntryType>({
          message: 'What kind of change?',
          options: ENTRY_TYPES.map(value => ({ value, label: value, hint: TYPE_HINTS[value] })),
        }),
      )
      const message = (
        await ask(
          p.text({
            message: 'Release note — a full sentence from the user’s point of view',
            placeholder: 'Fixed login loop after an expired session.',
            validate: value => (value?.trim() ? undefined : 'The note is empty.'),
          }),
        )
      ).trim()

      let fixes: string | undefined
      if (type === 'fixed') {
        const ids = await entryIds(WORKTREE, ROOT)
        const choice = await ask(
          p.select<string>({
            message: 'Does it fix a change that has not reached stable yet?',
            options: [
              { value: '', label: 'No' },
              ...ids.sort().map(id => ({ value: id, label: id })),
            ],
          }),
        )
        fixes = choice || undefined
      }

      const id = await ask(
        p.text({
          message: 'Entry id (the file name)',
          initialValue: await defaultEntryId(message),
          validate: value => entryIdError(value ?? ''),
        }),
      )

      p.outro(
        `Created ${await addEntry({ type, message, id, fixes })}. Commit it with your change.`,
      )
    },
  },

  preview: {
    label: 'Preview release notes',
    hint: 'what the next release of a channel lists',
    async run() {
      const [from, to] = await ask(
        p.select<[string, string]>({
          message: 'Which release?',
          options: [
            {
              value: ['canary', WORKTREE],
              label: 'Next canary',
              hint: 'on master, not in a canary yet',
            },
            {
              value: ['rc', 'canary'],
              label: 'Next rc',
              hint: 'in the latest canary, not in an rc yet',
            },
            {
              value: ['stable', 'rc'],
              label: 'Next stable',
              hint: 'in the latest rc, not in stable yet',
            },
          ],
        }),
      )
      const diff = await diffNotes(from, to)
      p.note(renderMarkdown(diff.notes), `${diff.from ?? 'start'} → ${diff.to}`)
      p.outro('')
    },
  },

  notes: {
    label: 'Show the notes of a release',
    hint: 'compared with the previous release of its channel',
    async run() {
      const all = await releases()
      if (all.length === 0) {
        p.outro('There are no release tags yet.')
        return
      }
      const tag = await ask(
        p.select<string>({
          message: 'Which release?',
          options: all
            .slice(-20)
            .reverse()
            .map(r => ({ value: r.tag, label: r.tag })),
        }),
      )
      const release = all.find(r => r.tag === tag)!
      const notes = await releaseNotes(all, release, ROOT)
      p.note(renderMarkdown(notes), `${tag} (since ${notes.previous?.tag ?? 'the start'})`)
      p.outro('')
    },
  },

  next: {
    label: 'Suggest the next tags',
    hint: 'per branch',
    async run() {
      p.note(await nextTags(), 'Next tags')
      p.outro(`Create the tag yourself: git tag <tag> && git push ${await remoteName()} <tag>`)
    },
  },

  build: {
    label: 'Start a release build',
    hint: 'of the checked-out tag',
    async run() {
      const atHead = parseReleases((await $`git tag --points-at HEAD`.text()).split('\n'))
      if (atHead.length === 0) {
        p.outro('HEAD has no release tag. Check one out first: git checkout <tag>')
        return
      }
      const tag =
        atHead.length === 1
          ? atHead[0].tag
          : await ask(
              p.select<string>({
                message: 'Which tag?',
                options: atHead.map(r => ({ value: r.tag, label: r.tag })),
              }),
            )

      const build = await prepareBuild(tag)
      p.note(build.markdown, `${tag} (since ${build.previous?.tag ?? 'the start'})`)
      const go = await ask(
        p.confirm({
          message: `Publish the GitHub release and start the EAS build for ${build.profiles.join(', ')}?`,
          initialValue: false,
        }),
      )
      if (!go) {
        p.outro('Nothing was published.')
        return
      }
      await publishBuild(build)
      p.outro(`Started. Follow the builds on expo.dev.`)
    },
  },
}

async function openMenu(): Promise<void> {
  p.intro('Release')
  const choice = await ask(
    p.select<string>({
      message: 'What do you want to do?',
      options: Object.entries(menu).map(([value, { label, hint }]) => ({ value, label, hint })),
    }),
  )
  await menu[choice].run()
}

try {
  if (flags.help || (command && !(command in commands)) || (!command && !process.stdin.isTTY)) {
    console.log(USAGE)
    if (command && !flags.help && !(command in commands)) process.exit(1)
  } else if (command) {
    await commands[command]()
  } else {
    await openMenu()
  }
} catch (error) {
  console.error(`\n❌ ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
