import { describe, expect, test } from 'bun:test'

import { encodeStateLeaves } from '@repo/tx-manifest'

import { loadLiquidNativeHost } from '../../../../testing/liquidNativeHost'

const smplx = await loadLiquidNativeHost()

const SOURCE = 'fn main() { }'
const NETWORK = 'liquidtestnet'

const DEBT = (owed: string) => ({
  payload: [{ align: 'right', endian: 'be', pad_to: 32, type: 'u64', value: owed }],
  type: 'tapdata',
})

const DISCRIMINATOR = (byte: string) => ({
  payload: [`0x${'00'.repeat(31)}${byte}`],
  type: 'tapdata',
})

function encode(declared: unknown[], instance: Record<string, string> = {}) {
  const encoded = encodeStateLeaves(declared, {
    at: 'a contract',
    scope: { instance, params: {} },
  })

  if (!encoded.ok) {
    throw new Error(encoded.reason)
  }

  return encoded.leaves
}

async function compiled(leaves?: string[]) {
  const program = new smplx.SmplxProgram(
    SOURCE,
    undefined,
    leaves === undefined ? undefined : JSON.stringify(leaves),
    false,
  )

  try {
    return {
      address: await program.trAddress(NETWORK),
      cmr: await program.cmr(),
      tapleafHash: await program.tapleafHash(),
    }
  } finally {
    program.uniffiDestroy()
  }
}

describe('the state this wallet encodes, against the address the compiler builds from that state', () => {
  test('what the wallet encodes is what the compiler takes', async () => {
    const leaves = encode([DISCRIMINATOR('00'), DEBT('1000')])

    expect(leaves).toEqual([`${'00'.repeat(32)}`, `${'00'.repeat(24)}00000000000003e8`])
    expect((await compiled(leaves)).address).toMatch(/^tex1p/)
  })

  test('a contract with state sits somewhere else than the same contract without', async () => {
    const stateful = await compiled(encode([DISCRIMINATOR('00'), DEBT('1000')]))

    expect(stateful.address).not.toBe((await compiled()).address)
  })

  test('and changing one value moves it again', async () => {
    const owing = await compiled(encode([DISCRIMINATOR('00'), DEBT('1000')]))
    const repaid = await compiled(encode([DISCRIMINATOR('00'), DEBT('600')]))

    expect(owing.address).not.toBe(repaid.address)
  })

  test('as does the byte that says a loan has been taken up', async () => {
    const offered = await compiled(encode([DISCRIMINATOR('00'), DEBT('1000')]))
    const active = await compiled(encode([DISCRIMINATOR('01'), DEBT('1000')]))

    expect(offered.address).not.toBe(active.address)
  })

  test('while the contract itself is the same contract throughout', async () => {
    const one = await compiled(encode([DISCRIMINATOR('00'), DEBT('1000')]))
    const other = await compiled(encode([DISCRIMINATOR('01'), DEBT('600')]))

    expect(one.cmr).toBe(other.cmr)
    expect(one.tapleafHash).toBe(other.tapleafHash)
  })

  test('a value read through the deployment lands where a literal would', () => {
    const read = encode([DEBT('instance.CURRENT_DEBT')], { CURRENT_DEBT: '1000' })

    expect(read).toEqual(encode([DEBT('1000')]))
  })

  test('a leaf that is not a full slot is refused before it reaches the compiler', () => {
    const encoded = encodeStateLeaves([{ payload: ['0x00'], type: 'tapdata' }], {
      at: 'a contract',
      scope: { instance: {}, params: {} },
    })

    expect(encoded.ok).toBe(false)
  })
})
