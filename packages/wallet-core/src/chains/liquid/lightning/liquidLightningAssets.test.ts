import { describe, expect, test } from 'bun:test'

import { loadLiquidNativeHost } from '../../../testing/liquidNativeHost'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { liquidLightningAssetIds, liquidNativeRawAssetId } from './liquidLightningAssets'

const lwk = await loadLiquidNativeHost()
const [mainnet, testnet] = createBuiltInLiquidChains()
const ISSUED = 'ab'.repeat(32)

describe('Liquid assets as ember names them', () => {
  test('the policy asset is `lbtc`, on each network', () => {
    // `Format.kt:98-106`: testnet `144c6543…9a49`, mainnet `6f0279e9…526d`.
    const testnetLbtc = liquidNativeRawAssetId(lwk, testnet!)
    const mainnetLbtc = liquidNativeRawAssetId(lwk, mainnet!)

    expect(testnetLbtc).toStartWith('144c6543')
    expect(testnetLbtc).toEndWith('9a49')
    expect(mainnetLbtc).toStartWith('6f0279e9')
    expect(mainnetLbtc).toEndWith('526d')

    const ids = liquidLightningAssetIds(testnetLbtc)

    expect(ids.toProvider(testnetLbtc)).toBe('lbtc')
    expect(ids.toRaw('lbtc')).toBe(testnetLbtc)
    // Another network's L-BTC is an issued asset here.
    expect(ids.toProvider(mainnetLbtc)).toBe(mainnetLbtc)
  })

  test('an issued asset keeps its id, lowercase on the way back', () => {
    const ids = liquidLightningAssetIds(liquidNativeRawAssetId(lwk, testnet!))

    expect(ids.toProvider(ISSUED)).toBe(ISSUED)
    expect(ids.toRaw(ISSUED.toUpperCase())).toBe(ISSUED)
  })
})
