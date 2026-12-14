import { expect, test } from 'bun:test'

import { assetReadiness, combinedReadiness } from './readiness'

test('an asset is ready with a normal channel, whatever else it has', () => {
  expect(
    assetReadiness({ channelStates: ['closing', 'normal', 'opening'], hasArrivingFunds: true }),
  ).toBe('ready')
  expect(assetReadiness({ channelStates: ['opening', 'closing'], hasArrivingFunds: false })).toBe(
    'opening-channel',
  )
  expect(assetReadiness({ channelStates: ['closing', 'closed'], hasArrivingFunds: true })).toBe(
    'closing',
  )
  expect(assetReadiness({ channelStates: ['closed'], hasArrivingFunds: true })).toBe(
    'funds-arriving',
  )
  expect(assetReadiness({ channelStates: ['closed'], hasArrivingFunds: false })).toBe('needs-funds')
})

test('one Lightning line shows its most advanced asset', () => {
  expect(combinedReadiness(['needs-funds', 'closing', 'ready'])).toBe('ready')
  expect(combinedReadiness(['funds-arriving', 'opening-channel'])).toBe('opening-channel')
  expect(combinedReadiness([])).toBe('needs-funds')
})
