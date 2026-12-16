import { describe, expect, test } from 'bun:test'

import {
  BITCOIN_MAINNET_CHAIN_ID,
  BITCOIN_REGTEST_CHAIN_ID,
  BITCOIN_SIGNET_CHAIN_ID,
} from '@repo/wallet-rpc'

import type { Http } from '../../../ports'
import { rejectionOf } from '../../../testing/rejection'
import { ChainSettingsError } from '../../errors'
import { BITCOIN_FAMILY, type BitcoinNetworkKind } from './BitcoinChainRecord'
import { createBitcoinChainIdentifier } from './createBitcoinChainIdentifier'
import { createBuiltInBitcoinChains } from './createBuiltInBitcoinChains'

const ESPLORA_URL = 'https://esplora.test/api'
const BITCOIN_GENESIS = '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f'
/** Bitcoin's genesis header: 80 bytes. */
const BITCOIN_GENESIS_HEADER =
  '0100000000000000000000000000000000000000000000000000000000000000000000003ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a29ab5f49ffff001d1dac2b7c'
const SIGNET_GENESIS = '00000008819873e925422c1ff0f99f7cc9bbb232af63a077a480a3633bee1ef6'
const LIQUID_GENESIS = '1466275836220db2944ca059a3a10ef6fd2ea684b0688d2c379296888a206003'
/** An Elements header: the Bitcoin fields, then the block's signed challenge and witness. */
const ELEMENTS_HEADER = `${BITCOIN_GENESIS_HEADER}01220020e51211e91d9cf4aec3bdc370a0303acde5d24baedb12235fdd2786885069d91c00`

/** An Esplora answering `paths`; every other path is a 404, `fails` a network failure. */
function esplora(
  paths: Record<string, string>,
  { fails = false } = {},
): Http & { asked: string[] } {
  const asked: string[] = []

  return {
    asked,
    fetch: (async (input: string | URL | Request) => {
      const url = input instanceof Request ? input.url : input.toString()

      asked.push(url)

      if (fails) throw new TypeError('Nothing listens there.')

      const body = paths[url.slice(ESPLORA_URL.length)]

      return body === undefined ? new Response('', { status: 404 }) : new Response(body)
    }) as typeof fetch,
  }
}

const draft = (network: BitcoinNetworkKind, esploraUrl = ESPLORA_URL) => ({
  family: BITCOIN_FAMILY,
  name: 'Custom',
  settings: { esploraUrl, network },
})

const bitcoinBackend = (genesis: string) =>
  esplora({
    '/block-height/0': `${genesis}\n`,
    [`/block/${genesis}/header`]: BITCOIN_GENESIS_HEADER,
  })

describe('a Bitcoin network', () => {
  test('is named by its Esplora genesis block (bip122 CAIP-2)', async () => {
    expect(
      await createBitcoinChainIdentifier({ http: bitcoinBackend(BITCOIN_GENESIS) })(
        draft('mainnet'),
      ),
    ).toBe(BITCOIN_MAINNET_CHAIN_ID)
    expect(
      await createBitcoinChainIdentifier({ http: bitcoinBackend(SIGNET_GENESIS) })(draft('signet')),
    ).toBe(BITCOIN_SIGNET_CHAIN_ID)
  })

  test('is refused on an Elements (Liquid) backend', async () => {
    const http = esplora({
      '/block-height/0': LIQUID_GENESIS,
      [`/block/${LIQUID_GENESIS}/header`]: ELEMENTS_HEADER,
    })
    const refused = await rejectionOf(createBitcoinChainIdentifier({ http })(draft('signet')))

    expect(refused).toBeInstanceOf(ChainSettingsError)
    expect(refused).toMatchObject({
      chainId: 'bip122:1466275836220db2944ca059a3a10ef6',
      code: 'wrong-family',
    })
  })

  test('is refused when its kind is not the one the backend serves', async () => {
    expect(
      await rejectionOf(
        createBitcoinChainIdentifier({ http: bitcoinBackend(BITCOIN_GENESIS) })(draft('regtest')),
      ),
    ).toMatchObject({ chainId: BITCOIN_MAINNET_CHAIN_ID, code: 'network-mismatch' })
  })

  test('is refused on a network the wallet does not know, whatever kind it is given', async () => {
    const http = bitcoinBackend('ab'.repeat(32))

    for (const network of ['mainnet', 'signet', 'regtest'] as const) {
      expect(
        await rejectionOf(createBitcoinChainIdentifier({ http })(draft(network))),
      ).toMatchObject({ chainId: `bip122:${'ab'.repeat(16)}`, code: 'network-mismatch' })
    }
  })

  test('is refused when the backend does not tell its network', async () => {
    for (const http of [
      esplora({}, { fails: true }),
      esplora({ '/block-height/0': 'not a hash' }),
    ]) {
      expect(
        await rejectionOf(createBitcoinChainIdentifier({ http })(draft('regtest'))),
      ).toMatchObject({ code: 'backend-unreachable' })
    }
  })

  test('keeps its id on an edit that keeps its Esplora and kind, without asking the backend', async () => {
    const http = esplora({}, { fails: true })
    const [mainnet] = createBuiltInBitcoinChains()
    const identify = createBitcoinChainIdentifier({ http })

    expect(await identify({ ...mainnet!, name: 'Renamed' }, mainnet)).toBe(mainnet!.id)
    expect(http.asked).toEqual([])
    expect(
      await rejectionOf(identify(draft('mainnet', 'https://other.test/api'), mainnet)),
    ).toMatchObject({ code: 'backend-unreachable' })
  })

  test('reaches a regtest node as a regtest', async () => {
    const regtestGenesis = '0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206'

    expect(
      await createBitcoinChainIdentifier({ http: bitcoinBackend(regtestGenesis) })(
        draft('regtest'),
      ),
    ).toBe(BITCOIN_REGTEST_CHAIN_ID)
  })
})
