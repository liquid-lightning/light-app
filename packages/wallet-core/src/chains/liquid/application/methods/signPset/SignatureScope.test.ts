import { describe, expect, test } from 'bun:test'

import { SignatureScope } from './SignatureScope'

const scope = (sighashType: number, input = 1, outputCount = 3) =>
  new SignatureScope(sighashType, input, outputCount).scope

describe('what a signature scope leaves open', () => {
  test('nothing for a signature over the whole transaction', () => {
    expect(scope(0)).toBeUndefined()
    expect(scope(1)).toBeUndefined()
    expect(scope(0x41)).toBeUndefined()
  })

  test('names the paired output for a single-output signature', () => {
    expect(scope(0x83)).toEqual({
      kind: 'partial',
      input: 2,
      inputs: 'one',
      outputs: 'paired',
      consequence: 'change-everything',
    })
    expect(scope(3)).toEqual({
      kind: 'partial',
      input: 2,
      inputs: 'all',
      outputs: 'paired',
      consequence: 'change-other-outputs',
    })
  })

  test('treats a single-output signature with no paired output as covering no outputs', () => {
    expect(scope(3, 3)).toEqual({
      kind: 'partial',
      input: 4,
      inputs: 'all',
      outputs: 'none',
      consequence: 'send-anywhere',
    })
  })

  test('a signature over no outputs, or over one input only', () => {
    expect(scope(2)).toMatchObject({ outputs: 'none', consequence: 'send-anywhere' })
    expect(scope(0x81)).toEqual({
      kind: 'partial',
      input: 2,
      inputs: 'one',
      outputs: 'all',
      consequence: 'add-inputs',
    })
  })

  test('flags a scope the wallet has no word for', () => {
    expect(scope(4)).toEqual({ kind: 'unrecognised', input: 2 })
  })
})
