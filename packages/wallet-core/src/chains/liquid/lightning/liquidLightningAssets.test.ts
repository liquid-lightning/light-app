import { describe, expect, test } from 'bun:test'

import { isLightningError } from '../../../lightning/errors'
import { loadWalletNativeHost } from '../../../testing/walletNativeHost'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { liquidLightningAssetIds } from './liquidLightningAssets'

const lwk = await loadWalletNativeHost()
const [mainnet, testnet] = createBuiltInLiquidChains()
const ISSUED = 'ab'.repeat(32)

function codeOf(run: () => unknown): string | null {
  try {
    run()
  } catch (error) {
    return isLightningError(error) ? error.code : 'other'
  }

  return null
}

describe('Liquid assets as the Lightning provider names them', () => {
  test("the policy asset is `lbtc`, or its own id, and the chain's native asset", () => {
    const ids = liquidLightningAssetIds(lwk, testnet!)
    const mainnetIds = liquidLightningAssetIds(lwk, mainnet!)
    // `Format.kt:98-106`: testnet `144c6543…9a49`, mainnet `6f0279e9…526d`.
    const testnetLbtc = ids.native.slice(`${testnet!.id}/elip144:`.length)

    expect(testnetLbtc).toStartWith('144c6543')
    expect(testnetLbtc).toEndWith('9a49')
    expect(mainnetIds.native).toEndWith('526d')
    expect(ids.toProvider(ids.native)).toBe('lbtc')
    expect(ids.toWallet('lbtc')).toBe(ids.native)
    expect(ids.toWallet(testnetLbtc.toUpperCase())).toBe(ids.native)
    expect(ids.providerNative).toMatchObject({ id: 'lbtc' })
    expect(ids.providerNative.matches(testnetLbtc)).toBe(true)
    expect(ids.providerNative.matches(ISSUED)).toBe(false)
  })

  test('an issued asset is its ELIP-144 id, lowercase on the way back', () => {
    const ids = liquidLightningAssetIds(lwk, testnet!)
    const assetId = `${testnet!.id}/elip144:${ISSUED}`

    expect(ids.toProvider(assetId)).toBe(ISSUED)
    expect(ids.toWallet(ISSUED.toUpperCase())).toBe(assetId)
  })

  test("another chain's asset and an unknown provider id are refused", () => {
    const ids = liquidLightningAssetIds(lwk, testnet!)

    expect(codeOf(() => ids.toProvider(`${mainnet!.id}/elip144:${ISSUED}`))).toBe('invalid-request')
    expect(codeOf(() => ids.toProvider(liquidLightningAssetIds(lwk, mainnet!).native))).toBe(
      'invalid-request',
    )
    expect(codeOf(() => ids.toWallet('usdt'))).toBe('provider')
  })
})
