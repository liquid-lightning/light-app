import {
  hostOf,
  type AssetId,
  type ChainFamily,
  type ChainRecord,
  type FamilyDetails,
  type PortfolioAsset,
} from '@repo/wallet-core'

import { assetChainId } from '@/helpers/caip'

import { bitcoinUi } from './bitcoin'
import type { ChainFamilyUi } from './chain-family-ui'
import { liquidUi } from './liquid'

export type { DappMethodCopy } from './chain-family-ui'

type ChainFamilyUiRegistry = { [F in ChainFamily]: ChainFamilyUi<F> }

/**
 * What the app shows of each chain family (`ChainFamilyUi`). A family added to the core fails to
 * compile here until it has its entry; screens reach it through the helpers below, never by name.
 */
export const chainFamilyUi: ChainFamilyUiRegistry = {
  liquid: liquidUi,
  bitcoin: bitcoinUi,
}

/** The entry of `family`. */
export function familyUi<F extends ChainFamily>(family: F): ChainFamilyUi<F> {
  return chainFamilyUi[family]
}

/** The block explorer page of `txid` on `chain`; null when the chain names no explorer. */
export function explorerTxUrl(chain: ChainRecord, txid: string) {
  return familyUi(chain.family).explorer.txUrl(chain, txid)
}

/** The block explorer page of an asset of `chain`; null when the chain names no explorer. */
export function explorerAssetUrl(chain: ChainRecord, assetId: AssetId) {
  return familyUi(chain.family).explorer.assetUrl(chain, assetId)
}

/** The id the user reads for an asset of `chain`; null when its family has none to show. */
export function shownAssetId(chain: ChainRecord, assetId: AssetId) {
  return familyUi(chain.family).shownAssetId(assetId)
}

/** Who the asset's family registry names as its issuer (a domain); null when none. */
export function assetIssuer(asset: PortfolioAsset) {
  return familyUi(asset.family).assetIssuer(asset)
}

/** Whether the app itself vouches for an issued asset, by its id. */
export function isKnownAsset(family: ChainFamily, assetId: AssetId) {
  return familyUi(family).knownAssets.some(known => known.assetId === assetId)
}

/** The token a known asset is on every network it is issued on; null for any other asset. */
export function sharedTokenOf(family: ChainFamily, assetId: AssetId) {
  return familyUi(family).knownAssets.find(known => known.assetId === assetId)?.token ?? null
}

/** The asset a shared token is on `chain`; null where the app's list names none. */
export function tokenAssetOn(chain: ChainRecord, token: string) {
  const known = familyUi(chain.family).knownAssets.find(
    candidate => candidate.token === token && assetChainId(candidate.assetId) === chain.id,
  )

  return known?.assetId ?? null
}

/**
 * Whether an asset bears an issued known asset's ticker without being it. A dapp request does not
 * say which asset is the network's own, so its coin's ticker is not compared.
 */
export function copiesKnownAsset(family: ChainFamily, assetId: AssetId, symbol: string) {
  const { knownAssets } = familyUi(family)

  return (
    !isKnownAsset(family, assetId) &&
    knownAssets.some(known => known.symbol.toLowerCase() === symbol.trim().toLowerCase())
  )
}

const knownSymbols = new Set(
  Object.values(chainFamilyUi).flatMap(({ knownAssets, nativeSymbol }) =>
    [nativeSymbol, ...knownAssets.map(({ symbol }) => symbol)].map(symbol => symbol.toLowerCase()),
  ),
)

/** Whether `symbol` is a known asset's or a network's own coin's, however it is cased. */
export function isKnownSymbol(symbol: string) {
  return knownSymbols.has(symbol.trim().toLowerCase())
}

/** Whether an asset's decimals and symbol are trustworthy (its family's registry lists it). */
export function isListedAsset(asset: PortfolioAsset) {
  return familyUi(asset.family).isListedAsset(asset)
}

/** The host of the server the wallet reads `chain` from. */
export function chainServerHost(chain: ChainRecord) {
  const url = familyUi(chain.family).serverUrl(chain)

  return hostOf(url) ?? url
}

/** What a recipient means for the sender, as its family tells it. */
export function FamilyRecipientDetails({
  recipient,
}: {
  recipient: FamilyDetails<'recipientDetails'>
}) {
  const { RecipientDetails } = familyUi(recipient.family)

  return <RecipientDetails details={recipient.details} />
}

/** A fee speed's line, as the fee's family tells it. */
export function FamilyFeeDetails({ fee }: { fee: FamilyDetails<'feeDetails'> }) {
  const { FeeDetails } = familyUi(fee.family)

  return <FeeDetails details={fee.details} />
}

/** Edits `chain` in its family's form, or adds a network of `family`. */
export function FamilyNetworkForm(props: { chain: ChainRecord } | { family: ChainFamily }) {
  if ('chain' in props) {
    const { NetworkForm, name } = familyUi(props.chain.family)

    return <NetworkForm chain={props.chain} familyName={name} />
  }

  const { NetworkForm, name } = familyUi(props.family)

  return <NetworkForm familyName={name} />
}
