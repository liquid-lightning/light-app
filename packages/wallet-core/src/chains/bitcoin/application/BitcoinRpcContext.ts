import { type DappAccountScope, resolveScopedDappAccount } from '../../../dapps/dappAccountScope'
import type { KeyManagerState } from '../../../key-manager/types'
import type { TransactionReceiptData } from '../../../shared/TransactionReceipt'
import type { WalletRpcBaseContext } from '../../../wallet-rpc/types'
import { explorerTxUrl } from '../../explorer'
import type { BitcoinAccount } from '../adapters/bdk/BitcoinAccount'
import type { BitcoinNative } from '../adapters/bdk/BitcoinNative'
import type { BitcoinAccounts } from '../adapters/bdk/createBitcoinAccounts'
import type { BitcoinTransfers } from '../adapters/bdk/createBitcoinTransfers'
import type { BitcoinSentTransactions } from '../adapters/bdk/sentTransactions'
import { bitcoinChainLabel, type BitcoinChainRecord } from '../chains/BitcoinChainRecord'
import { BITCOIN_NATIVE_ASSET, bitcoinAssetId } from '../domain/BitcoinAsset'

/** What a dapp request on a Bitcoin chain runs with: who asks, for which accounts, on which chain. */
export type BitcoinWalletRpcContext = WalletRpcBaseContext & {
  accountScope: DappAccountScope
  chain: BitcoinChainRecord
  keyManagerState: KeyManagerState
}

/** The context the router gives every Bitcoin method: the request's and the family's parts. */
export type BitcoinRpcMethodContext = BitcoinWalletRpcContext & {
  accounts: BitcoinAccounts
  native: BitcoinNative
  sentTransactions: Pick<BitcoinSentTransactions, 'remember'>
  transfers: BitcoinTransfers
}

/**
 * The account a request runs on: the one the dapp names (by its first external address, the
 * Reown account id, or its CAIP-10 id) or, when it names none, the session's default.
 */
export async function resolveBitcoinDappAccount(
  { accountScope, accounts, chain }: BitcoinRpcMethodContext,
  requestedAccount: string | undefined,
): Promise<BitcoinAccount> {
  const { account } = await resolveScopedDappAccount(
    accountScope,
    requestedAccount,
    chain.id,
    ({ accountGroupId }) => accounts.resolve(accountGroupId, chain),
    resolved => resolved.address,
  )

  return account
}

/** Whether `address` is one of the account's (revealed or within the wallet's lookahead). */
export function isAccountAddress(account: BitcoinAccount, address: string): boolean {
  try {
    return account.wallet.isMine(address)
  } catch {
    // Not an address of the chain's network: not the account's.
    return false
  }
}

/** The receipt of a dapp transaction: what it moved, in BTC, and where to see it. */
export function bitcoinTransactionReceipt(
  chain: BitcoinChainRecord,
  { amount, fee, txid }: { amount: bigint; fee: bigint | undefined; txid?: string },
): TransactionReceiptData {
  const asset = bitcoinAssetId(chain.id)
  const explorerUrl = txid === undefined ? null : explorerTxUrl(chain, txid)

  return {
    assets: {
      [asset]: { decimals: BITCOIN_NATIVE_ASSET.decimals, ticker: BITCOIN_NATIVE_ASSET.symbol },
    },
    changes: amount === 0n ? [] : [{ amount: amount.toString(), asset }],
    ...(explorerUrl === null ? {} : { explorerUrl }),
    fee: fee === undefined ? 'Not available' : `${fee} sats`,
    network: bitcoinChainLabel(chain),
    ...(txid === undefined ? {} : { txid }),
  }
}
