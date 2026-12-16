import { expect, test } from 'bun:test'

import { chosenSpeed, DEFAULT_FEE_SPEED } from './feeSpeeds'

test('the speed a confirmation came back with is the one picked, else the default', () => {
  expect(chosenSpeed({ speed: 'slow' })).toBe('slow')
  expect(chosenSpeed({ speed: 'warp' })).toBe(DEFAULT_FEE_SPEED)
  expect(chosenSpeed({ targetBlocks: 60 })).toBe(DEFAULT_FEE_SPEED)
  expect(chosenSpeed(undefined)).toBe(DEFAULT_FEE_SPEED)
})
