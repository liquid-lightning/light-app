import { describe, expect, test } from 'bun:test'

import { STUB_ENDPOINT_DATA } from '../../../lightning/ember/testing/createStubEmberNative'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { parseLiquidChainRecord } from '../chains/LiquidChainRecord'
import { LIQUID_MAINNET_CHAIN_ID } from '../domain/LiquidChain'
import { liquidLightningNetwork } from './liquidLightningNetworks'

const [mainnet, testnet] = createBuiltInLiquidChains()

describe('where a Liquid chain’s Lightning runs', () => {
  test('a built-in network runs where the app has a deployment for it, or has none', () => {
    const endpoints = { [LIQUID_MAINNET_CHAIN_ID]: STUB_ENDPOINT_DATA }

    expect(liquidLightningNetwork(mainnet!, endpoints)).toEqual({
      expectedNetwork: 'liquid',
      isTestNetwork: false,
    })
    expect(liquidLightningNetwork(testnet!, endpoints)).toBeNull()
  })

  test('a user-added network runs on its own network kind', () => {
    const chain = parseLiquidChainRecord({
      chainGroupId: 'liquid',
      id: 'liquid:regtest-genesis',
      name: 'Local',
      settings: { backend: { url: 'http://localhost:3002' }, network: 'regtest' },
    })

    expect(liquidLightningNetwork(chain, { [chain.id]: STUB_ENDPOINT_DATA })).toEqual({
      expectedNetwork: 'liquid-regtest',
      isTestNetwork: true,
    })
    expect(liquidLightningNetwork(chain, {})).toBeNull()
  })
})
