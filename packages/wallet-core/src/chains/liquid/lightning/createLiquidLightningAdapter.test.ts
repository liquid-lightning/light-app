import { describe, expect, test } from 'bun:test'

import type { FamilyScope } from '../../../chains/ChainFamilyModule'
import { rejectionOf } from '../../../testing/rejection'
import { loadWalletNativeHost } from '../../../testing/walletNativeHost'
import { createKeyedSend } from '../../../wallet/keyedSend'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import type { LiquidAccountRuntime } from '../contract'
import { createLiquidLightningAdapter } from './createLiquidLightningAdapter'

const lwk = await loadWalletNativeHost()
const [mainnet, testnet] = createBuiltInLiquidChains()
const SCOPE: FamilyScope<'liquid'> = { accountGroupId: 'account-group:1', chain: testnet! }

function compose() {
  const runtime = {
    parseAddress: async () => ({ status: 'invalid' }),
  } as unknown as LiquidAccountRuntime

  return createLiquidLightningAdapter({
    accounts: { inputOf: () => null },
    keyedSend: createKeyedSend({ onLocked: () => () => {} }),
    labels: { labelPage: async (_chainId, page) => page, record: async () => {} },
    lwk,
    runtime,
  })
}

describe('the Liquid family’s Lightning adapter', () => {
  test('runs each chain on its own network, with its BOLT11 prefix', () => {
    const lightning = compose()

    expect(lightning.network(testnet!)).toEqual({
      blockIntervalSecs: 60,
      expectedNetwork: 'liquid-testnet',
      invoicePrefix: 'lntex',
      isTestNetwork: true,
    })
    expect(lightning.network(mainnet!)).toMatchObject({ invoicePrefix: 'lnex' })
  })

  test('names the chain’s L-BTC `lbtc` to the provider', () => {
    const lightning = compose()
    const ids = lightning.assetIds(testnet!)

    expect(ids.toProvider(ids.native)).toBe('lbtc')
    expect(ids.native).not.toBe(lightning.assetIds(mainnet!).native)
  })

  test('reads no address, and sends nothing, for an unknown account', async () => {
    const lightning = compose()

    expect(await rejectionOf(lightning.sendInput.readAddress(SCOPE, 'tex1qnode'))).toMatchObject({
      code: 'invalid-request',
    })
    expect(
      await rejectionOf(
        lightning.wallet.send(SCOPE, {
          amount: '1',
          assetId: lightning.assetIds(testnet!).native,
          idempotencyKey: 'key',
          recipientAddress: 'tex1qnode',
        }),
      ),
    ).toMatchObject({ code: 'invalid-request' })
  })
})
