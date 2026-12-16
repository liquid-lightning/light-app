import { describe, expect, test } from 'bun:test'

import { parseUnits } from './formatters'

describe('reading a typed amount in base units', () => {
  test('scales whole and fractional digits by the decimals', () => {
    expect(parseUnits('1.5', 8)).toBe('150000000')
    expect(parseUnits('0.00000001', 8)).toBe('1')
    expect(parseUnits('.5', 2)).toBe('50')
    expect(parseUnits('12.', 2)).toBe('1200')
    expect(parseUnits(' 3 ', 2)).toBe('300')
  })

  test('drops leading zeros but keeps a zero amount', () => {
    expect(parseUnits('007.10', 2)).toBe('710')
    expect(parseUnits('0.00', 2)).toBe('0')
    expect(parseUnits('000', 8)).toBe('0')
  })

  test('refuses more fraction digits than the asset has', () => {
    expect(parseUnits('0.123456789', 8)).toBeNull()
    expect(parseUnits('1.5', 0)).toBeNull()
  })

  test('takes whole amounts of an asset without decimals', () => {
    expect(parseUnits('42', 0)).toBe('42')
    expect(parseUnits('42.', 0)).toBe('42')
  })

  test('refuses what is not a number', () => {
    for (const value of ['', '.', ' ', '1.2.3', '-1', '1e5', '1,5', 'abc']) {
      expect(parseUnits(value, 8)).toBeNull()
    }
  })
})
