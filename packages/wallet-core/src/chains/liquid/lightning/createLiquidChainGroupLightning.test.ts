import { describe, expect, test } from 'bun:test'

import type { DecodedBolt11, LightningScope } from '../../../lightning/contract'
import { createFakeLightning } from '../../../lightning/testing/createFakeLightning'
import { loadLiquidNativeHost } from '../../../testing/liquidNativeHost'
import { rejectionOf } from '../../../testing/rejection'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import type { LiquidChainGroup } from '../contract'
import { createLiquidKeyedSend } from '../services/wallet'
import { createLiquidChainGroupLightning } from './createLiquidChainGroupLightning'

const lwk = await loadLiquidNativeHost()
const [mainnet, testnet] = createBuiltInLiquidChains()
const SCOPE: LightningScope = { accountGroupId: 'account-group:1', chainId: testnet!.id }
const HASH = 'ab'.repeat(32)
const DECODED: DecodedBolt11 = {
  amount: '1000',
  description: null,
  expiresAt: null,
  kind: 'bolt11',
  payee: '02payee',
  paymentHash: HASH,
}

function compose() {
  const fake = createFakeLightning({ network: 'liquid-testnet' })
  const chainGroup = {
    accountRuntime: { parseAddress: async () => ({ status: 'invalid' }) },
  } as unknown as LiquidChainGroup
  const lightning = createLiquidChainGroupLightning({
    accounts: { inputOf: () => null },
    chainGroup,
    endpoints: { [testnet!.id]: fake.endpoint() },
    keyedSend: createLiquidKeyedSend({ chainGroup, onLocked: () => () => {} }),
    labels: { read: async () => ({}), record: async () => {} },
    lwk,
    provider: fake.provider,
    registrar: fake.registrar,
  })

  return { fake, lightning }
}

describe('the Liquid chain group’s Lightning', () => {
  test('offers Lightning where the app has an endpoint, on the chain’s network', () => {
    const { fake, lightning } = compose()

    expect(lightning.network(testnet!)).toEqual({
      endpoint: fake.endpoint(),
      expectedNetwork: 'liquid-testnet',
      isTestNetwork: true,
    })
    expect(lightning.network(mainnet!)).toBeNull()
  })

  test('reads a request of the chain through the node, and another network’s as wrong', async () => {
    const { lightning } = compose()
    const decoded: string[] = []
    const decode = async (request: string) => {
      decoded.push(request)

      return DECODED
    }

    expect(
      await lightning.readPaymentInput(SCOPE, testnet!, 'LIGHTNING:LNTEX10U1PEXAMPLE', decode),
    ).toMatchObject({ kind: 'bolt11', paymentHash: HASH, request: 'lntex10u1pexample' })
    expect(await lightning.readPaymentInput(SCOPE, testnet!, 'lnex10u1pexample', decode)).toEqual({
      kind: 'wrong-network',
    })
    expect(decoded).toEqual(['lntex10u1pexample'])
  })

  test('names the chain’s L-BTC `lbtc` to the provider', () => {
    const { lightning } = compose()
    const ids = lightning.assetIds(testnet!)

    expect(ids.toProvider(ids.nativeRawAssetId)).toBe('lbtc')
    expect(ids.nativeRawAssetId).not.toBe(lightning.assetIds(mainnet!).nativeRawAssetId)
  })

  test('has no secret, and sends nothing, for an unknown account', async () => {
    const { lightning } = compose()

    expect(
      await rejectionOf(lightning.accountSecret(SCOPE, testnet!)(async mnemonic => mnemonic)),
    ).toMatchObject({ code: 'invalid-request' })
    expect(
      await rejectionOf(
        lightning.wallet.send(SCOPE, testnet!, {
          amount: '1',
          idempotencyKey: 'key',
          recipientAddress: 'tex1qnode',
        }),
      ),
    ).toMatchObject({ code: 'invalid-request' })
  })
})
