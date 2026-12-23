import type { ChainRecordOf } from '../chains/ChainRecord'
import type { ChainFamily } from '../chains/families'
import type {
  ActivityPage,
  AssetId,
  SendTransferResult,
  SignedTransfer,
  TransferReview,
} from '../wallet/types'
import type {
  LightningAddressCheck,
  LightningAssetIds,
  LightningChainAdapter,
  LightningNetwork,
  LightningWalletTransfer,
} from './chainAdapter'
import type {
  LightningProviderClient,
  LightningScope,
  LightningWalletAction,
  Msat,
} from './contract'

/** Each family's Lightning side; a family without one offers no Lightning. */
export type LightningFamilies = { [F in ChainFamily]?: { lightning?: LightningChainAdapter<F> } }

/**
 * A chain's Lightning side for one account, its family's adapter bound to the typed chain, so the
 * service never branches on the family. `network` is null when the chain has no Lightning network.
 */
export type ChainLightning = {
  network: LightningNetwork | null
  /** Whether the provider runs nodes for the chain. */
  served: boolean
  assetIds: () => LightningAssetIds
  toBaseUnits: (amount: Msat) => string
  readAddress: (text: string) => Promise<LightningAddressCheck>
  uriSchemes: readonly string[]
  wallet: {
    inspectSend: (input: LightningWalletTransfer) => Promise<TransferReview>
    send: (
      input: LightningWalletTransfer,
      onSigned: (signed: SignedTransfer) => Promise<void>,
    ) => Promise<SendTransferResult>
    broadcast: (signed: SignedTransfer) => Promise<SendTransferResult>
    sendMayHaveBroadcast: (error: unknown) => boolean
    receiveAddress: () => Promise<string>
    label: (txid: string, action: LightningWalletAction) => Promise<void>
    knownTxids: () => Promise<ReadonlySet<string>>
    activityPage: (cursor: string | null, assetId: AssetId | null) => Promise<ActivityPage>
  }
}

/** A chain the provider serves, with its Lightning network. */
export type ScopeContext = ChainLightning & { network: LightningNetwork }

/** `chain`'s Lightning side for the scope's account; null when its family offers none. */
export function chainLightningOf<F extends ChainFamily>(
  families: LightningFamilies,
  client: LightningProviderClient,
  { accountGroupId }: LightningScope,
  chain: ChainRecordOf<F>,
): ChainLightning | null {
  const adapter = families[chain.family]?.lightning

  if (!adapter) return null

  const scope = { accountGroupId, chain }
  const { wallet } = adapter

  return {
    assetIds: () => adapter.assetIds(chain),
    network: adapter.network(chain),
    readAddress: text => adapter.sendInput.readAddress(scope, text),
    served: client.serves(chain.id),
    toBaseUnits: adapter.toBaseUnits,
    uriSchemes: adapter.sendInput.uriSchemes,
    wallet: {
      activityPage: (cursor, assetId) => wallet.activityPage(scope, cursor, assetId),
      broadcast: signed => wallet.broadcast(scope, signed),
      inspectSend: input => wallet.inspectSend(scope, input),
      knownTxids: () => wallet.knownTxids(scope),
      label: (txid, action) => wallet.label(chain, txid, action),
      receiveAddress: () => wallet.receiveAddress(scope),
      send: (input, onSigned) => wallet.send(scope, input, onSigned),
      sendMayHaveBroadcast: wallet.sendMayHaveBroadcast,
    },
  }
}

export function servesChain<F extends ChainFamily>(
  families: LightningFamilies,
  client: LightningProviderClient,
  chain: ChainRecordOf<F>,
): boolean {
  const adapter = families[chain.family]?.lightning

  return adapter !== undefined && adapter.network(chain) !== null && client.serves(chain.id)
}
