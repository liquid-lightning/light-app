import {
  LIGHTNING_WALLET_RPC_METHODS,
  type LightningGetInfoResult,
  type LightningWalletRpcMethod,
} from '@repo/wallet-rpc'

import { createLightningDappMethod, noParamsSchema, parseLightningParams } from '../context'

const METHOD = LIGHTNING_WALLET_RPC_METHODS.GET_INFO

/** Every Lightning method the wallet serves on a chain with Lightning. */
const SERVED_METHODS: LightningWalletRpcMethod[] = Object.values(LIGHTNING_WALLET_RPC_METHODS)

/** The account's node: its id, alias and network (NIP-47 `get_info`). */
export const getLightningInfo = createLightningDappMethod<unknown, null, LightningGetInfoResult>({
  confirmation: () => ({
    data: { kind: METHOD },
    message: "A dapp wants to read this account's Lightning node: its id, alias and network.",
    title: 'Share Lightning node info?',
  }),
  execute: async ({ context }) => {
    const info = await context.lightning.advanced.node(context.scope)

    return {
      alias: info.alias,
      blockHeight: info.blockHeight,
      color: info.color,
      methods: SERVED_METHODS,
      network: info.network,
      nodeId: info.id,
    }
  },
  id: METHOD,
  parse: params => parseLightningParams(noParamsSchema, params, METHOD),
  read: true,
  review: () => null,
})
