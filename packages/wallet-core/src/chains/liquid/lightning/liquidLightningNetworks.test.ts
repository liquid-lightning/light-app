import { describe, expect, test } from 'bun:test'

import type { ProviderEndpoint } from '../../../lightning/contract'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import { parseLiquidChainRecord } from '../chains/LiquidChainRecord'
import { LIQUID_MAINNET_CHAIN_ID } from '../domain/LiquidChain'
import { createEmberEndpoint } from './ember/emberTypes'
import { stubPem } from './ember/testing/createStubEmberNative'
import { liquidLightningNetwork } from './liquidLightningNetworks'

const [mainnet, testnet] = createBuiltInLiquidChains()
const APP_ENDPOINT: ProviderEndpoint = { data: {}, id: 'app-mainnet', provider: 'ember' }
const SERVICE = {
  appCertPem: stubPem('CERTIFICATE', 'app cert'),
  appKeyPem: stubPem('EC PRIVATE KEY', 'app key'),
  caPem: stubPem('CERTIFICATE', 'ca one'),
  url: 'https://localhost:50151',
}

/** A user-added regtest network as the chain store keeps it. */
const regtest = (settings: Record<string, unknown> = {}) =>
  parseLiquidChainRecord({
    chainGroupId: 'liquid',
    id: 'liquid:regtest-genesis',
    name: 'Local',
    settings: { backend: { url: 'http://localhost:3002' }, network: 'regtest', ...settings },
  })

describe('where a Liquid chain’s Lightning runs', () => {
  test('a built-in network runs on the app’s endpoint for it, or has none', () => {
    const endpoints = { [LIQUID_MAINNET_CHAIN_ID]: APP_ENDPOINT }

    expect(liquidLightningNetwork(mainnet!, endpoints)).toEqual({
      endpoint: APP_ENDPOINT,
      expectedNetwork: 'liquid',
      isTestNetwork: false,
    })
    expect(liquidLightningNetwork(testnet!, endpoints)).toBeNull()
  })

  test('a user-added network runs on the service in its settings', () => {
    const chain = regtest({ lightning: SERVICE })

    expect(liquidLightningNetwork(chain, {})).toEqual({
      endpoint: createEmberEndpoint(SERVICE),
      expectedNetwork: 'liquid-regtest',
      isTestNetwork: true,
    })
    expect(liquidLightningNetwork(regtest(), {})).toBeNull()
  })

  test('another CA is another endpoint, so nodes re-attach', () => {
    const one = liquidLightningNetwork(regtest({ lightning: SERVICE }), {})
    const other = liquidLightningNetwork(
      regtest({ lightning: { ...SERVICE, caPem: stubPem('CERTIFICATE', 'ca two') } }),
      {},
    )

    expect(one!.endpoint.id).not.toBe(other!.endpoint.id)
  })

  test('an incomplete or malformed service block is no chain record', () => {
    expect(() => regtest({ lightning: { ...SERVICE, appKeyPem: '' } })).toThrow()
    expect(() => regtest({ lightning: { ...SERVICE, url: 'localhost:50151' } })).toThrow()
    expect(() => regtest({ lightning: { ...SERVICE, caPem: 'ca one' } })).toThrow()
    expect(() => regtest({ lightning: { ...SERVICE, appKeyPem: SERVICE.appCertPem } })).toThrow()
  })
})
