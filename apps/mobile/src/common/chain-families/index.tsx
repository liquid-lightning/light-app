import type {
  AssetId,
  ChainFamily,
  ChainRecord,
  FamilyDetails,
  PortfolioAsset,
  ReceiveAddress,
} from '@repo/wallet-core'
import type { TFunction } from 'i18next'

import { bitcoinUi } from './bitcoin'
import type { ChainFamilyUi, ReceiveAddressViews } from './chain-family-ui'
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

/** Whether an asset's decimals and symbol are trustworthy (its family's registry lists it). */
export function isListedAsset(asset: PortfolioAsset) {
  return familyUi(asset.family).isListedAsset(asset)
}

/** What kind of network of its family `chain` is. */
export function networkKindLabel(chain: ChainRecord, t: TFunction) {
  return familyUi(chain.family).networkKindLabel(chain, t)
}

/** Receive: the address kinds of the address's family, the default first. */
export function receiveAddressViews(address: ReceiveAddress, t: TFunction): ReceiveAddressViews {
  return familyUi(address.family).receiveAddressViews(address, t)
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

/** The asset sheet's facts of the asset's family. */
export function FamilyAssetAbout({ asset }: { asset: PortfolioAsset }) {
  const { AssetAbout } = familyUi(asset.family)

  return <AssetAbout asset={asset} />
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
