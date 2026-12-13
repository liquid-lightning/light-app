import type { LiquidNative, Logger } from '../../../../ports'
import type { LiquidWalletBackend } from '../../application/backends/LiquidWalletBackend'
import type { LiquidScanClient } from './scan/createInlineScanClient'
import { getWalletActivityForAsset } from './wallet/getActivity'
import { getWalletBalanceForAsset } from './wallet/getBalance'
import {
  getWalletAddress,
  getWalletReceiveAddress,
  getWalletSigningAddress,
} from './wallet/getReceiveAddress'
import {
  getExplicitWalletUtxosForAsset,
  getFundingWalletUtxosForAsset,
  getWalletUtxosForAsset,
} from './wallet/getUTXOs'
import { getWalletDescriptorEntries } from './wallet/getWalletDescriptor'
import { readChainTipHeight } from './wallet/readChainTipHeight'
import { createLwkLiquidAccount, type LiquidAccountRegistry } from './wallet/resolveAccount'
import {
  broadcastTransfer,
  buildPricedTransfer,
  estimateMaxSend,
  inspectTransfer,
  parseAddress,
  quoteTransfer,
  sendTransfer,
  signTransfer,
} from './wallet/sendTransfer'
import type { SentTransactions } from './wallet/sentTransactions'
import { inspectMessageSigning, signMessage } from './wallet/signMessage'
import { blindAndInspectPset, signPset } from './wallet/signPset'
import { scanAccount } from './wallet/syncAccount'

export type LwkWalletBackendDependencies = {
  liquidAccountRegistry: LiquidAccountRegistry
  logger: Logger
  lwk: LiquidNative
  scanClient: LiquidScanClient
  /** Shared with the services that list and release held transactions. */
  sentTransactions: SentTransactions
}

export function createLwkWalletBackend(deps: LwkWalletBackendDependencies): LiquidWalletBackend {
  return {
    blindAndInspectPset,
    broadcastTransfer: (account, hex) => broadcastTransfer(deps.sentTransactions, account, hex),
    buildTransfer: async (account, params, rawAssetId, fee) =>
      (await buildPricedTransfer(account, params, rawAssetId, fee)).toString(),
    estimateMaxSend,
    getActivity: getWalletActivityForAsset,
    getAddress: getWalletAddress,
    getBalance: getWalletBalanceForAsset,
    getReceiveAddress: getWalletReceiveAddress,
    getSigningAddress: getWalletSigningAddress,
    getDescriptorEntries: getWalletDescriptorEntries,
    getExplicitUtxos: getExplicitWalletUtxosForAsset,
    getFundingUtxos: getFundingWalletUtxosForAsset,
    getTipHeight: readChainTipHeight,
    getUtxos: getWalletUtxosForAsset,
    inspectMessageSigning,
    inspectTransfer,
    parseAddress,
    resolveAccount: input => createLwkLiquidAccount(deps, input),
    quoteTransfer,
    sendTransfer: (account, params, rawAssetId, fee, note) =>
      sendTransfer(deps.sentTransactions, account, params, rawAssetId, fee, note),
    signMessage,
    signPset: (account, params, signedFor) => signPset(deps, account, params, signedFor),
    signTransfer,
    syncAccount: account => scanAccount(deps, account),
  }
}
