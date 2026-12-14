import { describe, expect, mock, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import { rejectionOf } from '../../../testing/rejection'
import { WalletRpcError, WalletRpcMethodNotFoundError } from '../../../wallet-rpc/errors'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { LIQUID_WALLET_RPC_METHODS } from '../domain/LiquidRpc'
import { scopedAccountIdentifier } from '../domain/scopedAccountIdentifier'
import type { LiquidWalletAccount } from './backends/LiquidWalletBackend'
import { createLiquidRpcRouter, type LiquidWalletRpcContext } from './createLiquidRpcRouter'
import type { LiquidDappAccountScope } from './LiquidRpcContext'

const [CHAIN] = createBuiltInLiquidChains()
const GLOBAL = `${CHAIN!.id}:b781-7bc7-db64-c3de-3937-7eb7-c9ab-f799`
const TARGET = { accountGroupId: 'account-group:1', accountGroupIndex: 0 } as const

function router() {
  return createLiquidRpcRouter({
    http: { fetch: mock() as unknown as typeof fetch },
    identityBackend: {} as never,
    logger: { warn: mock() } as unknown as Logger,
    walletBackend: {
      getAddress: () => ({ address: 'confidential', explicit: 'explicit' }),
      resolveAccount: async () =>
        ({ accountIdentifier: GLOBAL, chainId: CHAIN!.id }) as LiquidWalletAccount,
    } as never,
  })
}

/** A dapp session on `origin` that was granted the one account, and getAddress without asking. */
function sessionOn(origin: string): LiquidWalletRpcContext {
  const accountScope: LiquidDappAccountScope = {
    default: TARGET,
    origin,
    resolve: () => TARGET,
  }

  return {
    accountScope,
    authorization: { isGranted: () => true },
    chain: CHAIN!,
    keyManagerState: {} as never,
    requester: { origin, verification: 'verified' },
  }
}

describe('the account a dapp sees through the router', () => {
  test('is named by an identifier scoped to its origin, so two origins see two identifiers', async () => {
    const dispatcher = router()
    const read = async (origin: string) =>
      (
        (await dispatcher.dispatch(
          { method: LIQUID_WALLET_RPC_METHODS.GET_ADDRESS },
          sessionOn(origin),
        )) as { accountIdentifier: string }
      ).accountIdentifier

    const one = await read('https://one.example')
    const other = await read('https://other.example')

    expect(one).toBe(scopedAccountIdentifier(GLOBAL, 'https://one.example'))
    expect(other).toBe(scopedAccountIdentifier(GLOBAL, 'https://other.example'))
    expect(one).not.toBe(other)
    expect([one, other]).not.toContain(GLOBAL)
  })
})

describe('a Liquid method the router does not register', () => {
  test('is refused as unsupported and is not offered', async () => {
    const dispatcher = router()
    const method = LIQUID_WALLET_RPC_METHODS.PROCESS_CONFIDENTIAL_TRANSACTION

    const refusal = await rejectionOf(
      dispatcher.dispatch({ method, params: {} }, sessionOn('https://one.example')),
    )

    expect(refusal).toBeInstanceOf(WalletRpcMethodNotFoundError)
    expect((refusal as WalletRpcError).data).toEqual({ method, reason: 'method_not_found' })
    expect(dispatcher.methods).not.toContain(method)
  })
})
