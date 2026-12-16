import { LIGHTNING_WALLET_RPC_METHODS, type LightningGetBalanceResult } from '@repo/wallet-rpc'

import { createLightningDappMethod, noParamsSchema, parseLightningParams } from '../context'

const METHOD = LIGHTNING_WALLET_RPC_METHODS.GET_BALANCE

/** What the account's node can pay and be paid now, per asset (NIP-47 `get_balance`). */
export const getLightningBalance = createLightningDappMethod<
  unknown,
  null,
  LightningGetBalanceResult
>({
  confirmation: () => ({
    data: { kind: METHOD },
    message: "A dapp wants to read this account's Lightning balance.",
    title: 'Share Lightning balance?',
  }),
  execute: async ({ context: { lightning, scope } }) => {
    const [assets, balances] = await Promise.all([
      lightning.assets(scope),
      lightning.balances(scope),
    ])

    return {
      balances: balances.assets.flatMap(balance => {
        const asset = assets.find(candidate => candidate.assetId === balance.assetId)

        if (!asset) return []

        return [
          {
            assetId: asset.assetId,
            canReceive: balance.canReceive,
            canSend: balance.canSend,
            isNative: asset.isNative,
            name: asset.name,
            precision: asset.precision,
            symbol: asset.symbol,
          },
        ]
      }),
    }
  },
  id: METHOD,
  parse: params => parseLightningParams(noParamsSchema, params, METHOD),
  read: true,
  review: () => null,
})
