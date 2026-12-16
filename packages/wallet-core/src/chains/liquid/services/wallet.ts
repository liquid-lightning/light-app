import { unknownAccountGroupError } from '../../../accounts/accountGroups'
import { parseUnits } from '../../../shared/formatters'
import type { AssetId } from '../../../wallet/types'
import type { ChainFamilyWallet, FamilyScope } from '../../ChainFamilyModule'
import type { LiquidSentTransactions } from '../adapters/lwk/wallet/sentTransactions'
import type { ResolveLiquidWalletAccountInput } from '../application/backends/LiquidWalletBackend'
import { LIQUID_FAMILY, type LiquidChainRecord } from '../chains/LiquidChainRecord'
import type { LiquidAccountRuntime } from '../contract'
import { readLiquidPaymentUri } from '../domain/paymentUri'
import { parseLiquidAssetId, toLiquidAssetId } from '../domain/validation'
import type { LiquidAccounts } from './accounts'
import {
  toActivityPage,
  toLiquidTransferFee,
  toPortfolioAsset,
  toTransferReview,
} from './walletModels'

export type LiquidWalletDependencies = {
  accounts: Pick<LiquidAccounts, 'inputOf'>
  runtime: LiquidAccountRuntime
  sentTransactions: Pick<LiquidSentTransactions, 'release' | 'signedFor'>
}

/** The raw id of `assetId`, an asset of `chain`; undefined (the policy asset) without one. */
function rawAssetIdOf(chain: LiquidChainRecord, assetId: AssetId | undefined): string | undefined {
  return assetId === undefined ? undefined : parseLiquidAssetId(assetId, chain.id).rawAssetId
}

/** The Liquid family's wallet flows, for any account on any Liquid chain. */
export function createLiquidWallet({
  accounts,
  runtime,
  sentTransactions,
}: LiquidWalletDependencies): ChainFamilyWallet<'liquid'> {
  const inputOf = ({
    accountGroupId,
    chain,
  }: FamilyScope<'liquid'>): ResolveLiquidWalletAccountInput => {
    const input = accounts.inputOf(accountGroupId, chain)

    if (!input) throw unknownAccountGroupError(accountGroupId)

    return input
  }

  return {
    activity: async (scope, { assetId, cursor }) =>
      toActivityPage(
        scope.chain.id,
        await runtime.getActivity(
          inputOf(scope),
          rawAssetIdOf(scope.chain, assetId ?? undefined) ?? null,
          cursor,
        ),
      ),

    estimateMaxSend: async (scope, { assetId, recipientAddress }) => {
      const { feeSats, maxAmount } = await runtime.estimateMaxSend(inputOf(scope), {
        rawAssetId: rawAssetIdOf(scope.chain, assetId),
        recipientAddress,
      })

      return { fee: feeSats, maxAmount }
    },

    heldTransactions: {
      list: ({ accountGroupId, chain }) => sentTransactions.signedFor(chain, accountGroupId),
      release: async (_scope, txid) => sentTransactions.release(txid),
    },

    inspectTransfer: async (scope, { assetId, ...transfer }) =>
      toTransferReview(
        await runtime.inspectTransfer(inputOf(scope), {
          ...transfer,
          rawAssetId: rawAssetIdOf(scope.chain, assetId),
        }),
      ),

    async parsePaymentInput(scope, text) {
      const uri = readLiquidPaymentUri(text)

      if (!uri) return { status: 'invalid' }

      const checked = await runtime.parseAddress(inputOf(scope), uri.address)

      if (checked.status !== 'valid') return { status: checked.status }

      const { amount, label, lightning, message, rawAssetId } = uri
      // `readLiquidPaymentUri` gives an amount only with its asset.
      const baseUnits =
        amount === undefined || rawAssetId === undefined
          ? undefined
          : parseUnits(amount, await runtime.assetDecimals(scope.chain, rawAssetId))

      if (baseUnits === null) return { status: 'invalid' }

      return {
        request: {
          address: checked.address,
          details: { confidential: checked.isConfidential },
          family: LIQUID_FAMILY,
          ...(baseUnits === undefined ? {} : { amount: baseUnits }),
          ...(rawAssetId === undefined
            ? {}
            : { assetId: toLiquidAssetId(scope.chain.id, rawAssetId) }),
          ...(label === undefined ? {} : { label }),
          ...(lightning === undefined ? {} : { lightning }),
          ...(message === undefined ? {} : { message }),
        },
        status: 'valid',
      }
    },

    async receiveAddress(scope) {
      const { address, explicit, index } = await runtime.getReceiveAddress(inputOf(scope))

      return {
        address,
        details: { explicitAddress: explicit },
        family: LIQUID_FAMILY,
        index,
      }
    },

    rebroadcast: async (scope, signed) => runtime.rebroadcastTransfer(inputOf(scope), signed.hex),

    scanPortfolio: async scope => ({
      assets: (await runtime.scanPortfolio(inputOf(scope))).map(asset =>
        toPortfolioAsset(scope.chain.id, asset),
      ),
    }),

    sendTransfer: async (scope, { assetId, fee, ...transfer }, onSigned) =>
      runtime.sendTransfer(
        inputOf(scope),
        {
          ...transfer,
          ...(fee === undefined ? {} : { fee: toLiquidTransferFee(fee) }),
          rawAssetId: rawAssetIdOf(scope.chain, assetId),
        },
        onSigned,
      ),
  }
}
