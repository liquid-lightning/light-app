// CalVer release versions: `YY.M.MICRO[-canary.N | -rc.N]`.
//
// - `YY.M`: month the release line was cut (its first rc); fixed for the line.
//   No zero padding: semver forbids leading zeros.
// - `MICRO`: 0 for the first line of a month, +1 per further line or hotfix.
// - `N`: prerelease counter per version, from 1.
//
// Maintainers create the tags; `next*` only suggests the name to type.

export type Channel = 'canary' | 'rc' | 'stable'

export interface Release {
  tag: string
  channel: Channel
  counter: number
  major: number
  minor: number
  patch: number
  /** `major.minor.patch` */
  core: string
}

const NUMBER = '(0|[1-9]\\d*)'
const RELEASE_TAG = new RegExp(`^${NUMBER}\\.${NUMBER}\\.${NUMBER}(?:-(canary|rc)\\.${NUMBER})?$`)
/** Semver precedence of the prerelease labels: canary < rc < none. */
const RANK: Record<Channel, number> = { canary: 0, rc: 1, stable: 2 }

/** A tag that is exactly a release version, else null (`v1.0`, `-test.N`, `release/…`). */
export function parseRelease(tag: string): Release | null {
  const match = RELEASE_TAG.exec(tag)
  if (!match) return null

  const [, major, minor, patch, label, counter] = match
  return {
    tag,
    channel: (label as Channel | undefined) ?? 'stable',
    counter: Number(counter ?? 0),
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    core: `${major}.${minor}.${patch}`,
  }
}

const compareCore = (a: Release, b: Release) =>
  a.major - b.major || a.minor - b.minor || a.patch - b.patch

/** Semver order. */
export const compareReleases = (a: Release, b: Release) =>
  compareCore(a, b) || RANK[a.channel] - RANK[b.channel] || a.counter - b.counter

/** Release tags, oldest first. */
export function parseReleases(tags: string[]): Release[] {
  return tags
    .map(parseRelease)
    .filter(release => release !== null)
    .sort(compareReleases)
}

export function latest(releases: Release[], channel: Channel): Release | null {
  return releases.findLast(release => release.channel === channel) ?? null
}

/** Newest release of the same channel below `release`. */
export function previous(releases: Release[], release: Release): Release | null {
  return (
    releases.findLast(
      candidate => candidate.channel === release.channel && compareReleases(candidate, release) < 0,
    ) ?? null
  )
}

/** Highest MICRO of an rc or stable release on the `major.minor` line. */
function lineMicro(releases: Release[], major: number, minor: number): number | null {
  const micros = releases
    .filter(r => r.channel !== 'canary' && r.major === major && r.minor === minor)
    .map(r => r.patch)

  return micros.length ? Math.max(...micros) : null
}

/** Next core cut at `now`: this month, MICRO above every rc/stable of the month. */
function nextCore(releases: Release[], now: Date): string {
  const major = now.getUTCFullYear() % 100
  const minor = now.getUTCMonth() + 1
  const micro = lineMicro(releases, major, minor)

  return `${major}.${minor}.${micro === null ? 0 : micro + 1}`
}

/** The newest rc line that has not shipped and is still ahead of stable. */
function openRcLine(releases: Release[]): Release | null {
  const rc = latest(releases, 'rc')
  const stable = latest(releases, 'stable')

  return rc && !(stable && compareCore(rc, stable) <= 0) ? rc : null
}

function nextCounter(releases: Release[], channel: Channel, core: string): number {
  const counters = releases
    .filter(r => r.channel === channel && r.core === core)
    .map(r => r.counter)

  return Math.max(0, ...counters) + 1
}

export function nextCanary(releases: Release[], now: Date): string {
  const core = nextCore(releases, now)
  return `${core}-canary.${nextCounter(releases, 'canary', core)}`
}

/** Continues the open rc line, or cuts a new one. */
export function nextRc(releases: Release[], now: Date): string {
  const core = openRcLine(releases)?.core ?? nextCore(releases, now)
  return `${core}-rc.${nextCounter(releases, 'rc', core)}`
}

/** Ships the open rc line; without one, the next hotfix of the latest stable line. */
export function nextStable(releases: Release[]): string | null {
  const rc = openRcLine(releases)
  if (rc) return rc.core

  const stable = latest(releases, 'stable')
  if (!stable) return null

  return `${stable.major}.${stable.minor}.${lineMicro(releases, stable.major, stable.minor)! + 1}`
}
