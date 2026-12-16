import type { TransactionReceiptData } from '../../../shared/TransactionReceipt'
import { explorerTxUrl } from '../../explorer'
import { liquidChainLabel } from '../chains/LiquidChainRecord'
import { LIQUID_NATIVE_ASSET } from '../domain/LiquidAsset'
import { parseLiquidAssetId } from '../domain/validation'
import type { LiquidWalletAccount } from './backends/LiquidWalletBackend'
import type { LiquidRpcMethodContext } from './LiquidRpcContext'

export type KnownAsset = { decimals: number; ticker: string }

export async function readKnownAssets(
  context: Pick<LiquidRpcMethodContext, 'readPortfolioSnapshot'>,
  account: LiquidWalletAccount,
): Promise<Record<string, KnownAsset>> {
  const snapshot =
    account.accountGroupId === undefined
      ? null
      : await context.readPortfolioSnapshot?.(account.accountGroupId, account.chainId)
  const held = (snapshot?.data.assets ?? []).flatMap(asset =>
    asset.family === 'liquid' && asset.details.verified
      ? [
          [
            parseLiquidAssetId(asset.assetId, account.chainId).rawAssetId,
            { decimals: asset.decimals, ticker: asset.symbol },
          ] as const,
        ]
      : [],
  )

  return {
    ...Object.fromEntries(held),
    [account.rawPolicyAssetId]: {
      decimals: LIQUID_NATIVE_ASSET.decimals,
      ticker: LIQUID_NATIVE_ASSET.symbol,
    },
  }
}

export async function transactionReceipt(
  context: Pick<LiquidRpcMethodContext, 'chain' | 'readPortfolioSnapshot'>,
  account: LiquidWalletAccount,
  {
    changes,
    feeSats,
    txid,
  }: { changes: TransactionReceiptData['changes']; feeSats: string; txid?: string },
): Promise<TransactionReceiptData> {
  return {
    assets: await readKnownAssets(context, account),
    changes,
    explorerUrl: txid === undefined ? undefined : (explorerTxUrl(context.chain, txid) ?? undefined),
    fee: `${feeSats} sats`,
    network: liquidChainLabel(context.chain),
    txid,
  }
}
