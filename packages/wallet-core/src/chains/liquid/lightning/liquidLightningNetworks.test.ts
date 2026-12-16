import { describe, expect, test } from 'bun:test'

import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { parseLiquidChainRecord } from '../chains/LiquidChainRecord'
import { liquidLightningNetwork } from './liquidLightningNetworks'

const [mainnet, testnet] = createBuiltInLiquidChains()

describe('the Lightning network of a Liquid chain', () => {
  test('a built-in network runs on its own network', () => {
    expect(liquidLightningNetwork(mainnet!)).toEqual({
      expectedNetwork: 'liquid',
      invoicePrefix: 'lnex',
      isTestNetwork: false,
    })
    expect(liquidLightningNetwork(testnet!)).toEqual({
      expectedNetwork: 'liquid-testnet',
      invoicePrefix: 'lntex',
      isTestNetwork: true,
    })
  })

  test('a user-added network runs on its own network kind', () => {
    const chain = parseLiquidChainRecord({
      family: 'liquid',
      id: 'liquid:regtest-genesis',
      name: 'Local',
      settings: { backend: { url: 'http://localhost:3002' }, network: 'regtest' },
    })

    expect(liquidLightningNetwork(chain)).toEqual({
      expectedNetwork: 'liquid-regtest',
      invoicePrefix: 'lnert',
      isTestNetwork: true,
    })
  })
})
