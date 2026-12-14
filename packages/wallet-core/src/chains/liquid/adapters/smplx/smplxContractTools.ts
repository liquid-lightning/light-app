import type { LiquidNative } from '../../../../ports'
import type { LiquidContractTools } from '../../application/methods/processConfidentialTransaction'
import { assembleReviewedTransaction } from './assembleReviewedTransaction'
import {
  createSmplxProgramAbi,
  createSmplxProgramCompiler,
  createSmplxScriptHasher,
} from './compileProgramWithSmplx'
import { SMPLX_COMPILER_VERSIONS } from './compilerVersion'

// Any valid key sizes a confidential output; fee estimates never sign.
const SIZING_BLINDING_KEY = '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'

export type SmplxModule = Pick<
  LiquidNative,
  | 'SmplxError'
  | 'SmplxProgram'
  | 'SmplxSigner'
  | 'SmplxTransactionBuilder'
  | 'smplxEstimateStrictFee'
  | 'smplxProgramAbi'
>

export function smplxContractTools(smplx: SmplxModule) {
  return async (network: string): Promise<LiquidContractTools> => ({
    compiler: {
      abi: createSmplxProgramAbi(smplx),
      compile: createSmplxProgramCompiler(smplx),
      scriptHashOf: createSmplxScriptHasher(smplx, network),
      versions: SMPLX_COMPILER_VERSIONS,
    },

    estimateFee: (draft, feeRateSatsPerKvb, signingDerivationPath) =>
      assembleReviewedTransaction(
        draft,
        { blindingPublicKeyHex: SIZING_BLINDING_KEY, signingDerivationPath, smplx },
        builder => smplx.smplxEstimateStrictFee(builder, network, feeRateSatsPerKvb),
      ),

    async sign(mnemonic, review, signingDerivationPath) {
      const signer = new smplx.SmplxSigner(mnemonic, network)

      try {
        return await assembleReviewedTransaction(
          review,
          { blindingPublicKeyHex: signer.blindingPublicKey(), signingDerivationPath, smplx },
          async builder => {
            const { feeSats, hex, txid } = await signer.finalizeStrictFee(
              builder,
              review.feeRateSatsPerKvb,
            )

            return { feeSats, hex, txid }
          },
        )
      } finally {
        signer.uniffiDestroy()
      }
    },
  })
}
