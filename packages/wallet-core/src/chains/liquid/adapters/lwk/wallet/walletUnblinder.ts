import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { hexToBytes } from '@noble/hashes/utils.js'
import type { Unblind } from '@repo/tx-manifest'

import type { WalletNative } from '../../../../../ports'

const MASTER_BLINDING_KEY = /slip77\((?<key>[0-9a-f]{64})\)/

export function walletUnblinder(
  lwk: WalletNative,
  descriptor: string,
  scriptPubKeyHex: string,
): Unblind {
  const master = MASTER_BLINDING_KEY.exec(descriptor)?.groups?.key

  if (master === undefined) {
    return () => undefined
  }

  const blindingKey = hmac(sha256, hexToBytes(master), hexToBytes(scriptPubKeyHex))

  return (transactionHex, vout) => {
    try {
      const output = lwk.Transaction.fromString(transactionHex).outputs()[vout]

      if (!output?.isPartiallyBlinded()) {
        return undefined
      }

      const secrets = output.unblind(lwk.SecretKey.fromBytes(blindingKey))

      return {
        asset: secrets.asset(),
        assetBlindingFactor: secrets.assetBlindingFactor().toString(),
        sats: secrets.value(),
        valueBlindingFactor: secrets.valueBlindingFactor().toString(),
      }
    } catch {
      return undefined
    }
  }
}
