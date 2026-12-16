import { createEsploraTxOutReader } from '@repo/tx-manifest'

import type { Http, WalletNative } from '../../../ports'
import { resolveDappAccount } from '../application/dappAccountScope'
import { liquidFeeRateReader } from '../application/feeSpeeds'
import type { LiquidProcessCtDependencies } from '../application/methods/processConfidentialTransaction'
import { createLwkNetwork } from './lwk/createLwkNetwork'
import { addressReader } from './lwk/wallet/readAddress'
import type { SentTransactions } from './lwk/wallet/sentTransactions'
import { walletKeyOf } from './lwk/wallet/walletKey'
import { walletUnblinder } from './lwk/wallet/walletUnblinder'
import { withAccountMnemonic } from './lwk/wallet/withAccountMnemonic'
import { smplxContractTools } from './smplx/smplxContractTools'

export function processCtDependencies({
  http,
  lwk,
  sentTransactions,
}: {
  http: Http
  lwk: WalletNative
  sentTransactions: SentTransactions
}): LiquidProcessCtDependencies {
  return {
    broadcastTransaction: (account, txHex, note) =>
      sentTransactions.broadcast(account, txHex, note),
    contractTools: smplxContractTools(lwk),
    readAddress: async chain => addressReader(lwk, createLwkNetwork(lwk, chain)),
    readFeeRate: chain => liquidFeeRateReader(chain, http),
    readTxOut: chain => createEsploraTxOutReader(chain.settings.backend, http.fetch),
    rememberTransaction: (account, txHex, signedFor) =>
      sentTransactions.remember(account, txHex, signedFor),
    resolveAccount: resolveDappAccount,
    unblinder: async (account, scriptPubKeyHex) =>
      walletUnblinder(lwk, account.descriptor, scriptPubKeyHex),
    walletKeyOf,
    withMnemonic: (request, use) => withAccountMnemonic(lwk, request, use),
  }
}
