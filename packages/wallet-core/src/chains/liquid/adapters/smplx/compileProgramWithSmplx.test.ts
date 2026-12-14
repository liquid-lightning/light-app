import { describe, expect, test } from 'bun:test'

import type { LiquidNative } from '../../../../ports'
import { loadLiquidNativeHost } from '../../../../testing/liquidNativeHost'
import { rejectionOf } from '../../../../testing/rejection'
import {
  createSmplxProgramAbi,
  createSmplxProgramCompiler,
  createSmplxScriptHasher,
} from './compileProgramWithSmplx'

const smplx = await loadLiquidNativeHost()

const PROBE_SOURCE = 'fn main() { assert!(jet::eq_32(witness::A, witness::B)); }'
const SCRIPT = `5120${'11'.repeat(32)}`
const SCRIPT_HASH = '33'.repeat(32)
const CMR = 'cc'.repeat(32)
const TAPLEAF_HASH = '1e'.repeat(32)

type Construction = [
  source: string,
  argumentsJson?: string | null,
  extraLeavesJson?: string | null,
  includeDebugSymbols?: boolean | null,
]

type SmplxPrograms = Pick<LiquidNative, 'SmplxError' | 'SmplxProgram'>

function recording(
  answers: {
    address?: () => string
    cmr?: () => string
    scriptHash?: () => string
    scriptPubKeyHex?: () => string
    tapleafHash?: () => string
  } = {},
) {
  const built: Construction[] = []
  let freed = 0

  return {
    built,
    module: {
      SmplxError: { instanceOf: () => false },
      SmplxProgram: class {
        constructor(...construction: Construction) {
          built.push(construction)
        }
        async trAddress() {
          return answers.address?.() ?? 'tex1p_derived'
        }
        async cmr() {
          return answers.cmr?.() ?? CMR
        }
        uniffiDestroy() {
          freed += 1
        }
        async tapleafHash() {
          return answers.tapleafHash?.() ?? TAPLEAF_HASH
        }
        async scriptPubkey() {
          return answers.scriptPubKeyHex?.() ?? SCRIPT
        }
        async scriptHash() {
          return answers.scriptHash?.() ?? SCRIPT_HASH
        }
      },
    } as unknown as SmplxPrograms,
    released: () => freed,
  }
}

describe('what a compiled program is reported as', () => {
  async function compiled() {
    const { module } = recording()

    return await createSmplxProgramCompiler(module)({
      argumentsJson: '{}',
      extraLeavesJson: '[]',
      includeDebugSymbols: false,
      network: 'liquidtestnet',
      source: PROBE_SOURCE,
    })
  }

  test('carries what the contract is, not only where its funds sit', async () => {
    expect(await compiled()).toEqual({
      address: 'tex1p_derived',
      cmr: CMR,
      scriptPubKeyHex: SCRIPT,
      tapleafHash: TAPLEAF_HASH,
    })
  })

  test('and reports them apart, because they answer different questions', async () => {
    const answered = await compiled()

    expect(answered.cmr).not.toBe(answered.tapleafHash)
    expect(answered.cmr).not.toBe(answered.scriptPubKeyHex)
  })
})

describe('createSmplxProgramCompiler', () => {
  test('forwards the source, the arguments, the leaves and the build mode', async () => {
    const { built, module } = recording()

    await createSmplxProgramCompiler(module)({
      argumentsJson: '{"PUB_KEY":{"type":"Pubkey","value":"0x00"}}',
      extraLeavesJson: '[]',
      includeDebugSymbols: true,
      network: 'liquid',
      source: PROBE_SOURCE,
    })

    expect(built).toEqual([
      [PROBE_SOURCE, '{"PUB_KEY":{"type":"Pubkey","value":"0x00"}}', '[]', true],
    ])
  })

  test('forwards the mode the review decided, not one of its own', async () => {
    const { built, module } = recording()
    const compile = createSmplxProgramCompiler(module)
    const asked = {
      argumentsJson: '{}',
      extraLeavesJson: '[]',
      network: 'liquid',
      source: PROBE_SOURCE,
    }

    await compile({ ...asked, includeDebugSymbols: false })
    await compile({ ...asked, includeDebugSymbols: true })

    expect(built.map(construction => construction[3])).toEqual([false, true])
  })

  describe('what it releases', () => {
    test('releases the program it compiled', async () => {
      const { module, released } = recording()

      await createSmplxProgramCompiler(module)({
        argumentsJson: '{}',
        extraLeavesJson: '[]',
        includeDebugSymbols: false,
        network: 'liquid',
        source: PROBE_SOURCE,
      })

      expect(released()).toBe(1)
    })

    test('releases the program when reading it throws', async () => {
      const { module, released } = recording({
        address: () => {
          throw new Error('unknown network')
        },
      })

      expect(
        await rejectionOf(
          Promise.resolve(
            createSmplxProgramCompiler(module)({
              argumentsJson: '{}',
              extraLeavesJson: '[]',
              includeDebugSymbols: false,
              network: 'not-a-network',
              source: PROBE_SOURCE,
            }),
          ),
        ),
      ).toBeInstanceOf(Error)
      expect(released()).toBe(1)
    })
  })
})

describe('createSmplxScriptHasher', () => {
  test('binds the network and forwards everything the document decided', async () => {
    const { built, module } = recording()
    const hash = await createSmplxScriptHasher(
      module,
      'liquid-testnet',
    )({
      argumentsJson: '{}',
      extraLeavesJson: '[]',
      includeDebugSymbols: true,
      source: PROBE_SOURCE,
    })

    expect(hash).toBe(SCRIPT_HASH)
    expect(built).toEqual([[PROBE_SOURCE, '{}', '[]', true]])
  })

  test('releases the program, including when compiling it throws', async () => {
    const { module, released } = recording({
      scriptHash: () => {
        throw new Error('did not compile')
      },
    })

    expect(
      await rejectionOf(
        Promise.resolve(
          createSmplxScriptHasher(
            module,
            'liquid',
          )({
            argumentsJson: '{}',
            extraLeavesJson: '[]',
            includeDebugSymbols: false,
            source: PROBE_SOURCE,
          }),
        ),
      ),
    ).toBeInstanceOf(Error)
    expect(released()).toBe(1)
  })
})

const answering = (answer: string) =>
  createSmplxProgramAbi({
    SmplxError: { instanceOf: () => false },
    smplxProgramAbi: async () => answer,
  } as never)

describe('createSmplxProgramAbi', () => {
  test('reads the parameter and witness types the compiler reports for a contract', async () => {
    expect(
      await answering('{"parameters":{"SLOT_COUNT":"u8"},"witnesses":{"PATH":"Either<(), ()>"}}')(
        PROBE_SOURCE,
      ),
    ).toEqual({ parameters: { SLOT_COUNT: 'u8' }, witnesses: { PATH: 'Either<(), ()>' } })
  })

  test('throws on an answer that is not JSON at all', async () => {
    expect(await rejectionOf(Promise.resolve(answering('not json')(PROBE_SOURCE)))).toBeInstanceOf(
      Error,
    )
  })

  test('throws on an answer whose halves are not sets of names', async () => {
    for (const answer of ['[]', 'null', '{"parameters":{}}', '{"parameters":[],"witnesses":{}}']) {
      expect(await rejectionOf(Promise.resolve(answering(answer)(PROBE_SOURCE)))).toBeInstanceOf(
        Error,
      )
    }
  })

  test('throws naming the witness whose type is not a type', async () => {
    expect(
      await rejectionOf(
        Promise.resolve(answering('{"parameters":{},"witnesses":{"PATH":8}}')(PROBE_SOURCE)),
      ),
    ).toMatchObject({ message: expect.stringContaining('PATH') })
  })
})

describe('against the module this wallet ships', () => {
  const compile = createSmplxProgramCompiler(smplx)
  const asked = {
    argumentsJson: '{}',
    extraLeavesJson: '[]',
    includeDebugSymbols: false,
    network: 'liquid-testnet',
    source: PROBE_SOURCE,
  }

  test('reports both spellings of where a program is, from one compile', async () => {
    const compiled = await compile(asked)

    expect(compiled.address.startsWith('tex1p')).toBe(true)
    expect(compiled.scriptPubKeyHex).toMatch(/^(?:[0-9a-f]{2})+$/)
  })

  test('agrees with what a program compiled on its own says', async () => {
    const compiled = await compile(asked)
    const program = new smplx.SmplxProgram(PROBE_SOURCE, '{}', '[]', false)

    try {
      expect(compiled.address).toBe(await program.trAddress('liquid-testnet'))
      expect(compiled.scriptPubKeyHex).toBe(await program.scriptPubkey('liquid-testnet'))
    } finally {
      program.uniffiDestroy()
    }
  })

  test('builds a different program in the other mode', async () => {
    const plain = await compile(asked)
    const debug = await compile({ ...asked, includeDebugSymbols: true })

    expect(debug.scriptPubKeyHex).not.toBe(plain.scriptPubKeyHex)
  })

  test('hashes the same script the full compile locks to', async () => {
    const { scriptPubKeyHex } = await compile(asked)
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', Buffer.from(scriptPubKeyHex, 'hex')),
    )

    expect(await createSmplxScriptHasher(smplx, 'liquid-testnet')(asked)).toBe(
      Buffer.from(digest).toString('hex'),
    )
  })

  test("reads what the module says a contract's parameters and witnesses are", async () => {
    const declared = await createSmplxProgramAbi(smplx)(
      'fn main() { assert!(jet::eq_8(param::SLOTS, witness::COUNT)); }',
    )

    expect(declared).toEqual({ parameters: { SLOTS: 'u8' }, witnesses: { COUNT: 'u8' } })
  })

  test('lets a source that will not compile throw with the reason the module gives, rather than reporting an address for the source', async () => {
    expect(
      await rejectionOf(
        Promise.resolve(compile({ ...asked, source: 'fn main() { this is not simplicityhl }' })),
      ),
    ).toMatchObject({ message: expect.stringContaining('Program does not compile') })
  })

  test('lets an unknown network throw', async () => {
    expect(
      await rejectionOf(Promise.resolve(compile({ ...asked, network: 'not-a-network' }))),
    ).toBeInstanceOf(Error)
  })
})
