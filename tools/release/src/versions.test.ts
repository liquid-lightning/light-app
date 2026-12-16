import { test } from 'bun:test'
import assert from 'node:assert/strict'

import {
  nextCanary,
  nextRc,
  nextStable,
  parseRelease,
  parseReleases,
  previous,
} from './versions.ts'

const DEC = new Date('2026-12-09T12:00:00Z')
const JAN = new Date('2027-01-03T12:00:00Z')
const tags = (...list: string[]) => parseReleases(list)

test('only exact release versions are releases', () => {
  assert.equal(parseRelease('26.12.0-canary.3')?.channel, 'canary')
  assert.equal(parseRelease('26.12.0-rc.1')?.channel, 'rc')
  assert.equal(parseRelease('26.12.0')?.channel, 'stable')
  for (const tag of [
    'release/1.14.8-canary.0',
    'v26.12.0',
    '1.14.8-test.0',
    '26.01.0',
    '26.12.0-rc',
  ]) {
    assert.equal(parseRelease(tag), null, tag)
  }
})

test('releases sort numerically, canary before rc before stable', () => {
  assert.deepEqual(
    tags('26.12.0', '26.12.0-canary.10', '26.12.0-rc.1', '26.12.0-canary.9', '0.2.19').map(
      r => r.tag,
    ),
    ['0.2.19', '26.12.0-canary.9', '26.12.0-canary.10', '26.12.0-rc.1', '26.12.0'],
  )
})

test('canary: first after legacy tags, numeric counters, next core after an rc cut, new month', () => {
  assert.equal(nextCanary(tags('0.2.19', '0.2.18'), DEC), '26.12.0-canary.1')
  assert.equal(nextCanary(tags('26.12.0-canary.9'), DEC), '26.12.0-canary.10')
  assert.equal(nextCanary(tags('26.12.0-canary.4', '26.12.0-rc.1'), DEC), '26.12.1-canary.1')
  assert.equal(nextCanary(tags('26.12.1-canary.7', '26.12.0'), JAN), '27.1.0-canary.1')
})

test('rc: a line keeps its month; a second cut in a month takes the next MICRO', () => {
  assert.equal(nextRc(tags('26.12.0-rc.1'), JAN), '26.12.0-rc.2')
  assert.equal(nextRc(tags('26.12.0-rc.3', '26.12.0'), DEC), '26.12.1-rc.1')
})

test('stable suggests the open rc line, otherwise the next hotfix of the latest line', () => {
  assert.equal(nextStable(tags('26.12.0-rc.1', '26.12.0-rc.2')), '26.12.0')
  assert.equal(nextStable(tags('26.12.0-rc.2', '26.12.0', '27.1.0-canary.3')), '26.12.1')
  assert.equal(nextStable(tags('26.12.0', '26.12.1-rc.1', '26.12.1')), '26.12.2')
  assert.equal(nextStable(tags('26.12.0-canary.1')), null)
})

test('a hotfix that overtakes an open rc line closes it', () => {
  assert.equal(nextRc(tags('26.12.0', '26.12.1-rc.1', '26.12.2'), DEC), '26.12.3-rc.1')
})

test('previous stays within the channel', () => {
  const all = tags(
    '26.12.0-canary.1',
    '26.12.0-rc.1',
    '26.12.0-canary.2',
    '26.12.0-rc.2',
    '26.12.0',
  )
  assert.equal(previous(all, parseRelease('26.12.0-rc.2')!)?.tag, '26.12.0-rc.1')
  assert.equal(previous(all, parseRelease('26.12.0-canary.2')!)?.tag, '26.12.0-canary.1')
  assert.equal(previous(all, parseRelease('26.12.0')!), null)
})
