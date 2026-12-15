import { describe, expect, test } from 'bun:test'

import { isLightningError } from '../../../lightning/errors'
import { isWholeBaseUnits, msatToBaseUnits } from './units'

const U64_MAX = (2n ** 64n - 1n).toString()

function codeOf(run: () => unknown): string | null {
  try {
    run()
  } catch (error) {
    return isLightningError(error) ? error.code : 'other'
  }

  return null
}

describe('Liquid Lightning units', () => {
  test('a base unit is 1000 msat, exactly, past 2^53', () => {
    expect(msatToBaseUnits('2500000')).toBe('2500')
    expect(msatToBaseUnits('0')).toBe('0')
    expect(msatToBaseUnits('9007199254740993000')).toBe('9007199254740993')
  })

  test('msat that are not whole base units are no base units', () => {
    expect(isWholeBaseUnits('5000')).toBe(true)
    expect(isWholeBaseUnits('5001')).toBe(false)
    expect(codeOf(() => msatToBaseUnits('5001'))).toBe('invalid-request')
  })

  test('amounts that are not u64 decimal strings are refused', () => {
    for (const amount of ['-1', '1.5', '1e3', '', '01', ' 1', `${U64_MAX}0`, 'abc']) {
      expect(codeOf(() => msatToBaseUnits(amount))).toBe('invalid-request')
    }
  })
})
