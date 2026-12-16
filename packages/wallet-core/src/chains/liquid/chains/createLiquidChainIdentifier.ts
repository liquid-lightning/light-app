import type { Http, WalletNative } from '../../../ports'
import { type Bip122Genesis, readBip122Genesis } from '../../bip122Genesis'
import type { ChainFamilyModule } from '../../ChainFamilyModule'
import { ChainSettingsError } from '../../errors'
import { fetchLiquidBackend } from '../adapters/esplora/fetchLiquidBackend'
import { createLwkNetwork } from '../adapters/lwk/createLwkNetwork'
import type { LiquidChainBackend } from './LiquidChainRecord'

/**
 * Whether the backend serves an Elements chain: it knows the chain's policy asset (Esplora), or,
 * for an indexer without asset data (Waterfalls), its genesis header is no Bitcoin header.
 * Rejects when the backend cannot be reached.
 */
async function servesElements(
  http: Http,
  backend: LiquidChainBackend,
  genesis: Pick<Bip122Genesis, 'isBitcoinHeader'>,
  policyAsset: string,
): Promise<boolean> {
  if ((await fetchLiquidBackend(http, backend, `/asset/${policyAsset}`)).ok) return true

  return (await genesis.isBitcoinHeader()) === false
}

/**
 * The CAIP-2 id (bip122 profile) of the network a Liquid chain's backend serves, read from its
 * genesis block. The backend must serve an Elements chain (`servesElements`): a Bitcoin backend
 * shares the namespace. An edit that keeps the backend URL keeps the id without asking the
 * backend.
 */
export function createLiquidChainIdentifier({
  http,
  lwk,
}: {
  http: Http
  lwk: WalletNative
}): ChainFamilyModule<'liquid'>['identifyChain'] {
  return async (chain, previous) => {
    const { backend } = chain.settings

    if (previous && previous.settings.backend.url === backend.url) return previous.id

    const genesis = await readBip122Genesis(
      path => fetchLiquidBackend(http, backend, path),
      backend.url,
    )
    const { chainId } = genesis
    const policyAsset = createLwkNetwork(lwk, { ...chain, id: chainId })
      .policyAsset()
      .toString()
    let elements: boolean

    try {
      elements = await servesElements(http, backend, genesis, policyAsset)
    } catch (error) {
      throw new ChainSettingsError(
        'backend-unreachable',
        `The backend at ${backend.url} did not tell whether it serves Liquid.`,
        { cause: error, chainId },
      )
    }

    if (!elements) {
      throw new ChainSettingsError(
        'wrong-family',
        `The backend at ${backend.url} serves no Liquid (Elements) network.`,
        { chainId },
      )
    }

    return chainId
  }
}
