import type { KeyManagerState } from '../../../../../key-manager/types'
import { createWalletMethod } from '../../../../../wallet-methods/createWalletMethod'
import type { WalletRpcBaseContext } from '../../../../../wallet-rpc/types'
import { type LiquidChainRecord, liquidChainLabel } from '../../../chains/LiquidChainRecord'
import type {
  LiquidGetIdentityPublicKeyResult,
  ParsedLiquidGetIdentityPublicKeyParams,
} from '../../../domain/identity/types'
import {
  parseLiquidGetIdentityPublicKeyParams,
  requireIdentityOrigin,
} from '../../../domain/identity/validation'
import { LIQUID_WALLET_RPC_METHODS } from '../../../domain/LiquidRpc'
import type { LiquidIdentityBackend } from '../../backends/LiquidIdentityBackend'
import {
  IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
  type IdentityPublicKeyConfirmationData,
} from './confirmation'

export type LiquidGetIdentityPublicKeyContext = WalletRpcBaseContext & {
  chain: LiquidChainRecord
  identityBackend: LiquidIdentityBackend
  keyManagerState: KeyManagerState
}

export const getLiquidIdentityPublicKey = createWalletMethod<
  ParsedLiquidGetIdentityPublicKeyParams,
  LiquidGetIdentityPublicKeyContext,
  null,
  LiquidGetIdentityPublicKeyResult
>({
  confirmation: ({ context, params }) => ({
    confirmLabel: 'Share',
    data: {
      identity: params.identity,
      index: params.index,
      kind: IDENTITY_PUBLIC_KEY_CONFIRMATION_KIND,
      network: liquidChainLabel(context.chain),
    } satisfies IdentityPublicKeyConfirmationData,
    message: 'A dapp wants to read its identity key.',
    title: 'Share an identity key?',
  }),
  execute: ({ context, params }) =>
    context.identityBackend.getIdentityPublicKey({
      ...params,
      keyManagerState: context.keyManagerState,
    }),
  id: LIQUID_WALLET_RPC_METHODS.GET_IDENTITY_PUBLIC_KEY,
  parse: parseLiquidGetIdentityPublicKeyParams,
  read: true,
  review: ({ context, params }) => {
    requireIdentityOrigin(params.identity, context.requester)

    return null
  },
})
