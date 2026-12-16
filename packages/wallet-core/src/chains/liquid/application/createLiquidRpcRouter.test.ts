import { describe, expect, mock, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import type { DappAccountScope } from '../../../dapps/dappAccountScope'
import { rejectionOf } from '../../../testing/rejection'
import { WalletRpcError, WalletRpcInvalidParamsError } from '../../../wallet-rpc/errors'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { LIQUID_WALLET_RPC_METHODS } from '../domain/LiquidRpc'
import type { LiquidWalletAccount } from './backends/LiquidWalletBackend'
import { createLiquidRpcRouter, type LiquidWalletRpcContext } from './createLiquidRpcRouter'
import { createProcessLiquidConfidentialTransaction } from './methods/processConfidentialTransaction'

const [CHAIN] = createBuiltInLiquidChains()
const ADDRESS = 'lq1qqconfidential'
const TARGET = { accountGroupId: 'account-group:1', accountGroupIndex: 0 } as const

function router() {
  return createLiquidRpcRouter({
    additionalMethods: [createProcessLiquidConfidentialTransaction({} as never)],
    http: { fetch: mock() as unknown as typeof fetch },
    identityBackend: {} as never,
    logger: { warn: mock() } as unknown as Logger,
    walletBackend: {
      getAddress: () => ({ address: ADDRESS, explicit: 'explicit' }),
      resolveAccount: async () =>
        ({ accountIdentifier: `${CHAIN!.id}:dwid`, chainId: CHAIN!.id }) as LiquidWalletAccount,
    } as never,
  })
}

/** A dapp session granted the one account, and getAddress without asking. */
function session(): LiquidWalletRpcContext {
  const accountScope: DappAccountScope = { default: TARGET, targets: [TARGET] }

  return {
    accountScope,
    authorization: { isGranted: () => true },
    chain: CHAIN!,
    keyManagerState: {} as never,
    requester: {
      metadata: { icons: [], name: 'Example', url: 'https://one.example' },
      verified: { origin: 'https://one.example', validation: 'VALID' },
    },
  }
}

describe('the account a dapp sees through the router', () => {
  test('is its CAIP-10 account id, never the wallet descriptor id', async () => {
    const result = (await router().dispatch(
      { method: LIQUID_WALLET_RPC_METHODS.GET_ADDRESS },
      session(),
    )) as { accountIdentifier: string }

    expect(result.accountIdentifier).toBe(`${CHAIN!.id}:${ADDRESS}`)
  })
})

describe('the methods the router serves', () => {
  test('list as reads exactly those that may run without asking', () => {
    expect(router().readMethods).toEqual(
      [
        LIQUID_WALLET_RPC_METHODS.GET_ADDRESS,
        LIQUID_WALLET_RPC_METHODS.GET_BALANCE,
        LIQUID_WALLET_RPC_METHODS.GET_IDENTITY_PUBLIC_KEY,
        LIQUID_WALLET_RPC_METHODS.GET_UTXOS,
        LIQUID_WALLET_RPC_METHODS.GET_WALLET_DESCRIPTOR,
      ].sort(),
    )
  })
})

describe('a method registered beside the built-in ones', () => {
  test('is offered, as one that asks, and serves its requests', async () => {
    const dispatcher = router()
    const method = LIQUID_WALLET_RPC_METHODS.PROCESS_CONFIDENTIAL_TRANSACTION

    const refusal = await rejectionOf(dispatcher.dispatch({ method, params: {} }, session()))

    expect(dispatcher.methods).toContain(method)
    expect(dispatcher.readMethods).not.toContain(method)
    expect(refusal).toBeInstanceOf(WalletRpcInvalidParamsError)
    expect((refusal as WalletRpcError).data).toMatchObject({ reason: 'invalid_manifest_request' })
  })
})
