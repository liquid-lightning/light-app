import type { ReviewDependencies } from '@repo/tx-manifest'
import type { SmplxProgram } from '@repo/wallet-native'

import type { WalletNative } from '../../../../ports'

type CompileProgram = ReviewDependencies['compiler']['compile']
type ProgramAbiOf = ReviewDependencies['compiler']['abi']
type ScriptHashOf = ReviewDependencies['compiler']['scriptHashOf']

type SmplxFailures = Pick<WalletNative, 'SmplxError'>

type SmplxPrograms = Pick<WalletNative, 'SmplxError' | 'SmplxProgram'>

type ProgramConstruction = {
  argumentsJson: string
  extraLeavesJson: string
  includeDebugSymbols: boolean
  source: string
}

/**
 * A native Simplex failure as the error it describes: the binding's own message names only its
 * variant, and the reason travels in `inner.msg`. Anything else is returned as received.
 */
export function smplxFailure(smplx: SmplxFailures, error: unknown): unknown {
  return smplx.SmplxError.instanceOf(error) ? new Error(error.inner.msg, { cause: error }) : error
}

export function createSmplxProgramCompiler(smplx: SmplxPrograms): CompileProgram {
  return ({ network, ...construction }) =>
    withProgram(smplx, construction, async program => {
      const [address, cmr, scriptPubKeyHex, tapleafHash] = await Promise.all([
        program.trAddress(network),
        program.cmr(),
        program.scriptPubkey(network),
        program.tapleafHash(),
      ])

      return { address, cmr, scriptPubKeyHex, tapleafHash }
    })
}

export function createSmplxScriptHasher(smplx: SmplxPrograms, network: string): ScriptHashOf {
  return construction => withProgram(smplx, construction, program => program.scriptHash(network))
}

export function createSmplxProgramAbi(
  smplx: Pick<WalletNative, 'SmplxError' | 'smplxProgramAbi'>,
): ProgramAbiOf {
  return async source => {
    let reported: string

    try {
      reported = await smplx.smplxProgramAbi(source)
    } catch (error) {
      throw smplxFailure(smplx, error)
    }

    const answered: unknown = JSON.parse(reported)
    const { parameters, witnesses } = (answered ?? {}) as Record<string, unknown>

    return {
      parameters: typesOf(parameters, 'parameter'),
      witnesses: typesOf(witnesses, 'witness'),
    }
  }
}

/** Builds the program, reads it, and releases it whether or not the read succeeds. */
async function withProgram<T>(
  smplx: SmplxPrograms,
  { argumentsJson, extraLeavesJson, includeDebugSymbols, source }: ProgramConstruction,
  read: (program: SmplxProgram) => Promise<T>,
): Promise<T> {
  let program: SmplxProgram | undefined

  try {
    program = new smplx.SmplxProgram(source, argumentsJson, extraLeavesJson, includeDebugSymbols)

    return await read(program)
  } catch (error) {
    throw smplxFailure(smplx, error)
  } finally {
    program?.uniffiDestroy()
  }
}

function typesOf(answered: unknown, kind: string): Record<string, string> {
  if (typeof answered !== 'object' || answered === null || Array.isArray(answered)) {
    throw new TypeError(
      `the compiler did not report this contract's ${kind} types as a set of names.`,
    )
  }

  for (const [name, type] of Object.entries(answered)) {
    if (typeof type !== 'string') {
      throw new TypeError(
        `the compiler reported the type of ${kind} ${name} as ${JSON.stringify(type)}, which does ` +
          'not name a type.',
      )
    }
  }

  return answered as Record<string, string>
}
