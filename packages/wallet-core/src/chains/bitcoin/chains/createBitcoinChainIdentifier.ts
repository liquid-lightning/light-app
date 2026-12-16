import type { Http } from '../../../ports'
import { readBip122Genesis } from '../../bip122Genesis'
import type { ChainFamilyModule } from '../../ChainFamilyModule'
import { ChainSettingsError } from '../../errors'
import { fetchEsplora } from '../adapters/esplora/fetchEsplora'
import { type BITCOIN_FAMILY, bitcoinNetworkKindOf } from './BitcoinChainRecord'

/**
 * The CAIP-2 id (bip122 profile) of the network a Bitcoin chain's Esplora serves, read from its
 * genesis block. The backend must serve Bitcoin (an 80-byte genesis header: an Elements chain
 * shares the namespace), a network the wallet knows, of the kind the settings name. Every signet
 * shares one genesis block, so a custom signet is named as the Signet network. An edit that keeps
 * the URL and the kind keeps the id without asking the backend.
 */
export function createBitcoinChainIdentifier({
  http,
}: {
  http: Http
}): ChainFamilyModule<typeof BITCOIN_FAMILY>['identifyChain'] {
  return async (chain, previous) => {
    const { esploraUrl, network } = chain.settings

    if (
      previous &&
      previous.settings.esploraUrl === esploraUrl &&
      previous.settings.network === network
    ) {
      return previous.id
    }

    const { chainId, isBitcoinHeader } = await readBip122Genesis(
      path => fetchEsplora(http, esploraUrl, path),
      esploraUrl,
    )
    let bitcoin: boolean | null = null
    let cause: unknown

    try {
      bitcoin = await isBitcoinHeader()
    } catch (error) {
      cause = error
    }

    if (bitcoin === null) {
      throw new ChainSettingsError(
        'backend-unreachable',
        `The backend at ${esploraUrl} did not tell whether it serves Bitcoin.`,
        cause === undefined ? { chainId } : { cause, chainId },
      )
    }

    if (!bitcoin) {
      throw new ChainSettingsError(
        'wrong-family',
        `The backend at ${esploraUrl} serves no Bitcoin network.`,
        { chainId },
      )
    }

    const served = bitcoinNetworkKindOf(chainId)

    if (served === undefined) {
      throw new ChainSettingsError(
        'network-mismatch',
        `The backend at ${esploraUrl} serves a Bitcoin network the wallet does not know.`,
        { chainId },
      )
    }

    if (served !== network) {
      throw new ChainSettingsError(
        'network-mismatch',
        `The backend at ${esploraUrl} serves a ${served} network, not a ${network} one.`,
        { chainId },
      )
    }

    return chainId
  }
}
