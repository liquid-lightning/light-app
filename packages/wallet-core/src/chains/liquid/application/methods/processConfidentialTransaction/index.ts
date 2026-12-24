import {
  type ActionRequest,
  isRefusal,
  type ManifestReview,
  parseActionRequest,
  type ReadAddress,
  type ReadFeeRate,
  type ReadTxOut,
  Refusal,
  type ReviewDependencies,
  reviewManifestAction,
  type SelectableUtxo,
  toShownConfirmation,
  type TransactionDraft,
  type Unblind,
} from '@repo/tx-manifest'

import type { KeySourceId } from '../../../../../accounts/account-registry/model/identifiers'
import { accountGroupName } from '../../../../../accounts/accountGroups'
import type { KeyManagerState } from '../../../../../key-manager/types'
import { createWalletMethod } from '../../../../../wallet-methods/createWalletMethod'
import {
  WALLET_RPC_ERROR_CODES,
  WALLET_RPC_ERROR_REASONS,
  WalletRpcError,
  WalletRpcInvalidParamsError,
} from '../../../../../wallet-rpc/errors'
import { chosenSpeed, type SpeedRate } from '../../../../../wallet/feeSpeeds'
import type { SignedHold } from '../../../../../wallet/sentTransactions'
import type { TransactionNote } from '../../../../../wallet/types'
import { type LiquidChainRecord, liquidChainLabel } from '../../../chains/LiquidChainRecord'
import {
  LIQUID_WALLET_RPC_METHODS,
  type LiquidProcessConfidentialTransactionIssuance,
  type LiquidProcessConfidentialTransactionResult,
} from '../../../domain/LiquidRpc'
import type { LiquidFundingUtxo, LiquidWalletAccount } from '../../backends/LiquidWalletBackend'
import { readKnownAssets, transactionReceipt } from '../../confirmationFacts'
import type { resolveDappAccount } from '../../dappAccountScope'
import { readSpeedRates } from '../../feeSpeeds'
import type { LiquidRpcMethodContext } from '../../LiquidRpcContext'
import { heldCoins } from '../../signedHold'
import { PROCESS_CT_CONFIRMATION_KIND, type ProcessCtConfirmationData } from './confirmation'

export type LiquidProcessCtContext = LiquidRpcMethodContext

type SpeedReviews = (SpeedRate & { review: ManifestReview })[]

const EXTERNAL_CHAIN = 0

/**
 * The only account contract actions run on. The smplx SDK signer hard-codes the key path
 * `m/84h/{coin}h/0h` (`vendor/smplx/crates/sdk/src/signer/core.rs:1075-1078`), and account N
 * derives `m/84'/coin'/N'`, so on any other account it would sign with account 0's key.
 */
const CONTRACT_ACCOUNT_INDEX = 0

const SMPLX_NETWORKS: Record<string, string> = {
  mainnet: 'liquid',
  regtest: 'elements-regtest',
  testnet: 'liquid-testnet',
}

export type LiquidContractTools = {
  compiler: ReviewDependencies['compiler']
  estimateFee: (
    draft: TransactionDraft,
    feeRateSatPerKvb: number,
    signingDerivationPath: string,
  ) => Promise<bigint>
  sign: (
    mnemonic: string,
    review: ManifestReview,
    signingDerivationPath: string,
  ) => Promise<{ feeSats: bigint; hex: string; txid: string }>
}

export type LiquidProcessCtDependencies = {
  broadcastTransaction: (
    account: LiquidWalletAccount,
    txHex: string,
    note: TransactionNote,
  ) => Promise<string>
  contractTools: (network: string) => Promise<LiquidContractTools>
  rememberTransaction: (
    account: LiquidWalletAccount,
    txHex: string,
    signedFor: SignedHold,
  ) => Promise<void>
  readFeeRate: (chain: LiquidChainRecord) => ReadFeeRate
  readTxOut: (chain: LiquidChainRecord) => ReadTxOut
  readAddress: (chain: LiquidChainRecord) => Promise<ReadAddress>
  resolveAccount: typeof resolveDappAccount
  unblinder: (account: LiquidWalletAccount, scriptPubKeyHex: string) => Promise<Unblind>
  walletKeyOf: (descriptor: string, index: number) => string
  /** Hands the wallet's phrase to `use`; the smplx signer derives account 0 from it. */
  withWalletMnemonic: <T>(
    input: { keyManagerState: KeyManagerState; keySourceId?: KeySourceId },
    use: (mnemonic: string) => Promise<T>,
  ) => Promise<T>
}

export const createProcessLiquidConfidentialTransaction = (
  dependencies: LiquidProcessCtDependencies,
) =>
  createWalletMethod<
    ActionRequest,
    LiquidProcessCtContext,
    SpeedReviews,
    LiquidProcessConfidentialTransactionResult
  >({
    confirmation: async ({ context, params, review }) => {
      const account = await dependencies.resolveAccount(context)

      return {
        data: {
          ...(account.accountGroupId !== undefined && { accountGroupId: account.accountGroupId }),
          assets: await readKnownAssets(context, account),
          broadcast: params.broadcast,
          kind: PROCESS_CT_CONFIRMATION_KIND,
          network: liquidChainLabel(context.chain),
          speeds: review.map(({ review: atSpeed, ...rate }) => ({
            ...rate,
            shown: toShownConfirmation(atSpeed.confirmation),
          })),
        } satisfies ProcessCtConfirmationData,
        title: 'Perform a contract action?',
      }
    },
    execute: async ({ choice, context, params, review: speeds }) => {
      const speed = chosenSpeed(choice)
      const review = speeds.find(candidate => candidate.speed === speed)!.review
      const network = requireNetwork(context)
      const account = await dependencies.resolveAccount(context)
      const tools = await dependencies.contractTools(network)

      const signed = await refusedAsRpcError(() =>
        dependencies.withWalletMnemonic(
          {
            keyManagerState: context.keyManagerState,
            ...(account.keySourceId === undefined ? {} : { keySourceId: account.keySourceId }),
          },
          mnemonic => tools.sign(mnemonic, review, signingDerivationPathOf(context, account)),
        ),
      )

      if (signed.feeSats !== review.estimatedFeeSats) {
        throw new WalletRpcInvalidParamsError(
          `The signed transaction pays a fee of ${signed.feeSats} sats, and the fee shown ` +
            `was ${review.estimatedFeeSats} sats.`,
          { reject: 'built-something-else' },
          WALLET_RPC_ERROR_REASONS.INVALID_MANIFEST_REQUEST,
        )
      }

      const { feeSats, hex, txid } = signed
      const result = { feeSats: feeSats.toString(), transactionHex: hex, txid }
      const created = {
        ...(review.deployment === undefined ? {} : { deployment: review.deployment }),
        ...(review.issuances.length === 0 ? {} : { issuances: review.issuances.map(issuanceOf) }),
      }

      const note = { action: params.action, origin: context.requester?.verified.origin ?? '' }

      if (!params.broadcast) {
        await dependencies.rememberTransaction(account, hex, {
          ...note,
          holding: heldCoins(
            account.chainId,
            review.inputOrder.flatMap(input =>
              input.source === 'wallet' ? [{ amount: input.utxo.amount, asset: input.asset }] : [],
            ),
          ),
        })

        return { broadcast: false, ...created, ...result }
      }

      return {
        broadcast: true,
        ...created,
        ...result,
        txid: await dependencies.broadcastTransaction(account, hex, note),
      }
    },
    id: LIQUID_WALLET_RPC_METHODS.PROCESS_CONFIDENTIAL_TRANSACTION,
    parse: parseRequest,
    receipt: async ({ choice, context, result, review: speeds }) => {
      const speed = chosenSpeed(choice)
      const shown = toShownConfirmation(
        speeds.find(candidate => candidate.speed === speed)!.review.confirmation,
      )

      return transactionReceipt(context, await dependencies.resolveAccount(context), {
        changes: shown.netEffect.map(effect => ({
          amount: effect.sats.value,
          asset: effect.asset.value,
        })),
        feeSats: shown.feeSats.value,
        txid: result.broadcast ? result.txid : undefined,
      })
    },
    review: async ({ context, params }) => {
      const network = requireNetwork(context)
      const account = await dependencies.resolveAccount(context)

      requireContractAccount(account)

      const tools = await dependencies.contractTools(network)

      await context.walletBackend.syncAccount(account)

      const readAddress = await dependencies.readAddress(context.chain)
      const signingAddress = context.walletBackend.getSigningAddress(account)
      const walletScriptPubKeyHex = readAddress(signingAddress.address).scriptPubKeyHex
      const reviewAt = async (feeRateSatPerKvb: number) =>
        reviewManifestAction(params, {
          accountLabel: accountGroupName(
            context.keyManagerState.accountModel,
            account.accountGroupId,
            account.accountGroupIndex ?? 0,
          ),
          chain: {
            network,
            policyAsset: account.rawPolicyAssetId,
            readAddress,
            readChainTip: async () => context.walletBackend.getTipHeight(account),
            readFeeRate: async () => feeRateSatPerKvb,
            readTxOut: dependencies.readTxOut(context.chain),
          },
          compiler: tools.compiler,
          estimateFee: (draft, rate) =>
            tools.estimateFee(draft, rate, signingDerivationPathOf(context, account)),
          wallet: {
            address: signingAddress.explicit,
            holdingsOf: asset => fundable(context, account, asset),
            key: dependencies.walletKeyOf(account.descriptor, signingAddress.index),
            scriptPubKeyHex: walletScriptPubKeyHex,
            unblind: await dependencies.unblinder(account, walletScriptPubKeyHex),
          },
        })

      const rates = await readSpeedRates(dependencies.readFeeRate(context.chain))
      const distinct = [...new Set(rates.map(({ feeRateSatPerKvb }) => feeRateSatPerKvb))]
      const results = await Promise.all(distinct.map(reviewAt))
      const refused = results.find(isRefusal)

      if (refused !== undefined) {
        throw new WalletRpcInvalidParamsError(
          refused.reason,
          { reject: refused.reject },
          WALLET_RPC_ERROR_REASONS.INVALID_MANIFEST_REQUEST,
        )
      }

      return rates.map(rate => ({
        ...rate,
        review: results[distinct.indexOf(rate.feeRateSatPerKvb)] as ManifestReview,
      }))
    },
    spends: true,
  })

async function refusedAsRpcError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof Refusal) {
      throw new WalletRpcInvalidParamsError(
        error.reason,
        { reject: error.reject },
        WALLET_RPC_ERROR_REASONS.INVALID_MANIFEST_REQUEST,
      )
    }

    throw error
  }
}

function issuanceOf({
  asset,
  entropy,
  inputId,
  reissuanceToken,
}: ManifestReview['issuances'][number]): LiquidProcessConfidentialTransactionIssuance {
  return { entropy, input: inputId, issuedAsset: asset, reissuanceToken }
}

function parseRequest(params: unknown): ActionRequest {
  const parsed = parseActionRequest(params)

  if (!parsed.ok) {
    throw new WalletRpcInvalidParamsError(
      parsed.malformed.message,
      parsed.malformed.details,
      WALLET_RPC_ERROR_REASONS.INVALID_MANIFEST_REQUEST,
    )
  }

  return parsed.request
}

/** The wallet's own outputs in one asset, as the review selects from. */
function fundable(
  context: LiquidProcessCtContext,
  account: LiquidWalletAccount,
  rawAssetId: string,
): SelectableUtxo[] {
  const held: LiquidFundingUtxo[] = [
    ...context.walletBackend.getExplicitUtxos(account, rawAssetId),
    ...context.walletBackend.getFundingUtxos(account, rawAssetId),
  ]

  const selectable: SelectableUtxo[] = []

  for (const { blindingSecrets, derivationPath, scriptPubKey, ...utxo } of held) {
    const candidate: SelectableUtxo = { ...utxo, scriptPubKeyHex: scriptPubKey }

    if (blindingSecrets) {
      candidate.blindingSecretsJson = JSON.stringify(blindingSecrets)
    }

    if (derivationPath) {
      candidate.derivationPath = derivationPath
    }

    selectable.push(candidate)
  }

  return selectable
}

function signingDerivationPathOf(
  context: LiquidProcessCtContext,
  account: LiquidWalletAccount,
): string {
  return `${EXTERNAL_CHAIN}/${context.walletBackend.getSigningAddress(account).index}`
}

/** Rejects, before anything is reviewed or signed, an account contract actions cannot sign for. */
function requireContractAccount(account: LiquidWalletAccount): void {
  const accountGroupIndex = account.accountGroupIndex ?? 0

  if (accountGroupIndex === CONTRACT_ACCOUNT_INDEX) return

  throw new WalletRpcError(
    WALLET_RPC_ERROR_CODES.UNSUPPORTED_METHOD,
    'Contract actions are supported on the first account only.',
    WALLET_RPC_ERROR_REASONS.UNSUPPORTED_ACCOUNT,
    {
      accountGroupIndex,
      method: LIQUID_WALLET_RPC_METHODS.PROCESS_CONFIDENTIAL_TRANSACTION,
      supportedAccountGroupIndexes: [CONTRACT_ACCOUNT_INDEX],
    },
  )
}

function requireNetwork(context: LiquidProcessCtContext): string {
  const network = SMPLX_NETWORKS[context.chain.settings.network]

  if (!network) {
    throw new WalletRpcInvalidParamsError(
      `Contract actions are not supported on ${context.chain.settings.network}.`,
      undefined,
      WALLET_RPC_ERROR_REASONS.INVALID_MANIFEST_REQUEST,
    )
  }

  return network
}
