import type { TxOutSecretsLike, WolletLike } from '@repo/wallet-native'

import type { WalletNative } from '../../../../../ports'
import type { LiquidUtxoSnapshot } from '../../../application/backends/LiquidWalletBackend'
import { readOwnedWalletUtxos } from './readOwnedWalletUtxos'

export class WalletCoins {
  private readonly byOutpoint: Map<string, LiquidUtxoSnapshot>

  constructor(coins: LiquidUtxoSnapshot[]) {
    this.byOutpoint = new Map(
      coins
        .filter(coin => coin.confidential || coin.spendable)
        .map(coin => [`${coin.txid}:${coin.vout}`, coin]),
    )
  }

  static of(wollet: WolletLike): WalletCoins {
    return new WalletCoins(readOwnedWalletUtxos(wollet))
  }

  find(outpoint: string): LiquidUtxoSnapshot | undefined {
    return this.byOutpoint.get(outpoint)
  }

  static secretsOf(lwk: WalletNative, coin: LiquidUtxoSnapshot): TxOutSecretsLike {
    const asset = coin.rawAssetId
    const value = BigInt(coin.amountSats)
    const blinding = coin.blindingSecrets
    return blinding
      ? new lwk.TxOutSecrets(
          asset,
          lwk.AssetBlindingFactor.fromString(blinding.assetBlindingFactor),
          value,
          lwk.ValueBlindingFactor.fromString(blinding.valueBlindingFactor),
        )
      : lwk.TxOutSecrets.fromExplicit(asset, value)
  }
}
