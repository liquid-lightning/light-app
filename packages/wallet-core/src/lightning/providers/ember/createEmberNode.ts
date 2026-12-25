import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js'
import type {
  ChannelSide as NativeChannelSide,
  ChannelState,
  CloseCause,
  CloseType,
  EmberNodeLike,
  InvoiceStatus,
  NodePhase,
  OutputStatus,
  PaymentStatus,
  PeerChannel,
} from '@repo/wallet-native'

import { bytesToBase64 } from '../../../shared/base64'
import type {
  AllFunds,
  ChannelSide,
  CloseChannelResult,
  DecodedRequest,
  LightningChannelState,
  LightningInvoiceStatus,
  LightningNode,
  NodeFeeRate,
  LightningPaymentStatus,
  Msat,
  PaymentResult,
  ProviderAssetPayable,
  ProviderChannel,
  ProviderClosedChannel,
  ProviderInvoice,
  ProviderNativeAsset,
  ProviderPayment,
  ProviderPhase,
  UtxoStatus,
} from '../../contract'
import { LightningError } from '../../errors'
import { notedAssetOf, readNotedAssets } from './datastoreAssets'
import { emberCall } from './emberErrors'
import type { EmberConnection, EmberNative } from './emberTypes'
import { readWrappedAssetInvoice } from './wrappedAssetInvoice'

const msat = (value: bigint): Msat => value.toString()

/** Unix seconds as Unix ms; ember and CLN write 0 for "none". */
const msOrNull = (seconds: bigint | number | undefined): number | null =>
  seconds === undefined || Number(seconds) === 0 ? null : Number(seconds) * 1000

/**
 * The 15 CLN channel states (`ember-client` `primitives.proto:38-54`) as the contract's four, with
 * CLN's own name for details. Opening: the (dual-)open steps up to lock-in. Normal: usable, also
 * while a splice confirms. Closing: from shutdown until the funds are resolved on chain.
 */
function channelStateOf(
  { ChannelState: S }: Pick<EmberNative, 'ChannelState'>,
  state: ChannelState,
): [LightningChannelState, string] {
  switch (state) {
    case S.Openingd:
      return ['opening', 'OPENINGD']
    case S.ChanneldAwaitingLockin:
      return ['opening', 'CHANNELD_AWAITING_LOCKIN']
    case S.DualopendOpenInit:
      return ['opening', 'DUALOPEND_OPEN_INIT']
    case S.DualopendOpenCommitted:
      return ['opening', 'DUALOPEND_OPEN_COMMITTED']
    case S.DualopendOpenCommittReady:
      return ['opening', 'DUALOPEND_OPEN_COMMIT_READY']
    case S.DualopendAwaitingLockin:
      return ['opening', 'DUALOPEND_AWAITING_LOCKIN']
    case S.ChanneldNormal:
      return ['normal', 'CHANNELD_NORMAL']
    case S.ChanneldAwaitingSplice:
      return ['normal', 'CHANNELD_AWAITING_SPLICE']
    case S.ChanneldShuttingDown:
      return ['closing', 'CHANNELD_SHUTTING_DOWN']
    case S.ClosingdSigexchange:
      return ['closing', 'CLOSINGD_SIGEXCHANGE']
    case S.ClosingdComplete:
      return ['closing', 'CLOSINGD_COMPLETE']
    case S.AwaitingUnilateral:
      return ['closing', 'AWAITING_UNILATERAL']
    case S.FundingSpendSeen:
      return ['closing', 'FUNDING_SPEND_SEEN']
    case S.Onchain:
      return ['closing', 'ONCHAIN']
    case S.Closed:
      return ['closed', 'CLOSED']
  }
}

/**
 * A cooperative close the node broadcast: from then on it lists the money on chain itself. CLN
 * tells it from a unilateral one, whose outputs unlock later, only in the channel's status log.
 */
const COOPERATIVE_CLOSE = 'CLOSINGD_SIGEXCHANGE:We agreed on a closing fee'
/** CLN keeps a channel listed for 100 blocks after its money is all back on chain. */
const CLOSE_RESOLVED = 'ONCHAIN:All outputs resolved'

/** A channel's contract state, with whether the node already lists a closing one's money. */
function settlementOf(
  native: Pick<EmberNative, 'ChannelState'>,
  { state, status }: Pick<PeerChannel, 'state' | 'status'>,
): { isSettled: boolean; providerState: string; state: LightningChannelState } {
  const { ChannelState: S } = native
  const [contractState, providerState] = channelStateOf(native, state)
  const has = (entry: string) => status.some(line => line.startsWith(entry))
  const isBroadcast =
    state === S.ClosingdComplete || state === S.FundingSpendSeen || state === S.Onchain
  const isSettled = isBroadcast && has(COOPERATIVE_CLOSE)
  const isResolved = state === S.Onchain && (isSettled || has(CLOSE_RESOLVED))

  return { isSettled, providerState, state: isResolved ? 'closed' : contractState }
}

// Sizes in virtual bytes, measured on Liquid Testnet (Dec 2026) with one input; the node's own
// `onchain_fee_estimates` assume Bitcoin's smaller transactions.
const OPEN_VBYTES = 269
const CLOSE_VBYTES = 285
const SEND_VBYTES = 257
const INPUT_VBYTES = 70
const ISSUED_OPEN_VBYTES = 938
const ISSUED_SEND_VBYTES = 364
/** What the assets plugin puts into an issued asset's channel for its closing fee. */
const ISSUED_CLOSE_RESERVE_MSAT = 2_000_000n

/** What a native channel keeps on our side for its own closing, beside the reserve. */
const CHANNEL_FEE_RESERVE_MSAT = 6_840_000n
/** The dust limit: the least a channel reserve can be. */
const MIN_CHANNEL_RESERVE_MSAT = 546_000n

/**
 * ember's phase of the node's pod. `Deleting` stays its own phase: the node is going away and is not
 * re-created from here. `GetNodeInfo` reports a stopped node as provisioning (it wakes it), so an
 * active read never yields `stopped`.
 */
function phaseOf(
  { NodePhase: P }: Pick<EmberNative, 'NodePhase'>,
  phase: NodePhase,
): ProviderPhase {
  switch (phase) {
    case P.Provisioning:
      return 'starting'
    case P.Running:
      return 'running'
    case P.Stopped:
      return 'stopped'
    case P.Failed:
      return 'failed'
    case P.Deleting:
      return 'deleting'
    case P.Unspecified:
      return 'unknown'
  }
}

function sideOf(
  { ChannelSide: S }: Pick<EmberNative, 'ChannelSide'>,
  side: NativeChannelSide,
): ChannelSide {
  switch (side) {
    case S.Local:
      return 'local'
    case S.Remote:
      return 'remote'
  }
}

function utxoStatusOf(
  { OutputStatus: S }: Pick<EmberNative, 'OutputStatus'>,
  status: OutputStatus,
): UtxoStatus {
  switch (status) {
    case S.Unconfirmed:
      return 'unconfirmed'
    case S.Confirmed:
      return 'confirmed'
    case S.Spent:
      return 'spent'
    case S.Immature:
      return 'immature'
  }
}

/**
 * The assetswap plugin's asset invoice wrapper: base64url (no padding) of
 * `{ v: 1, bolt11, payment_hash, asset, amount_msat }`, as light-app wraps a BOLT11 for an asset
 * payment (`SheetHost.kt:1003-1018`). `amount_msat` is written from the decimal string, so u64
 * amounts keep every digit.
 */
function wrapAssetInvoice({
  amount,
  asset,
  bolt11,
  paymentHash,
}: {
  amount: Msat
  asset: string
  bolt11: string
  paymentHash: string
}): string {
  const json = `{"v":1,"bolt11":${JSON.stringify(bolt11)},"payment_hash":${JSON.stringify(paymentHash)},"asset":${JSON.stringify(asset)},"amount_msat":${BigInt(amount).toString()}}`

  return bytesToBase64(utf8ToBytes(json))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

/** What ember pays or quotes for `payable`; a BOLT11 is wrapped in the native asset. */
function wrappedOf(payable: ProviderAssetPayable, native: ProviderNativeAsset): string {
  return payable.kind === 'asset-invoice'
    ? payable.wrapped
    : wrapAssetInvoice({
        amount: payable.amount,
        asset: native.id,
        bolt11: payable.request,
        paymentHash: payable.paymentHash,
      })
}

function paymentHashOf(payable: ProviderAssetPayable, native: ProviderNativeAsset): string {
  if (payable.kind === 'bolt11') return payable.paymentHash

  const read = readWrappedAssetInvoice(payable.wrapped, native.id)

  if (!read || 'invalid' in read)
    throw new LightningError('invalid-request', 'Not a valid asset invoice.')

  return read.invoice.paymentHash
}

/** `host:port` as light-app splits it for `connect_peer`; no port when none parses. */
function splitAddress(address: string): { host: string; port: number | undefined } {
  const colon = address.lastIndexOf(':')

  if (colon < 0) return { host: address, port: undefined }

  const port = address.slice(colon + 1)

  return {
    host: address.slice(0, colon),
    port: /^\d+$/.test(port) && Number(port) <= 0xffff_ffff ? Number(port) : undefined,
  }
}

function createEmberNode(
  native: EmberNative,
  node: EmberNodeLike,
  nativeAsset: ProviderNativeAsset,
): LightningNode {
  const call = <T>(run: () => Promise<T>) => emberCall(native, run)
  /** An asset id as ember reports it, the native asset always by its one id. */
  const assetIdOf = (id: string): string => (nativeAsset.matches(id) ? nativeAsset.id : id)

  function invoiceStatusOf(status: InvoiceStatus): LightningInvoiceStatus {
    switch (status) {
      case native.InvoiceStatus.Unpaid:
        return 'unpaid'
      case native.InvoiceStatus.Paid:
        return 'paid'
      case native.InvoiceStatus.Expired:
        return 'expired'
    }
  }

  function paymentStatusOf(status: PaymentStatus): LightningPaymentStatus {
    switch (status) {
      case native.PaymentStatus.Pending:
        return 'pending'
      case native.PaymentStatus.Complete:
        return 'complete'
      case native.PaymentStatus.Failed:
        return 'failed'
    }
  }

  function closeTypeOf(type: CloseType): CloseChannelResult['closeType'] {
    switch (type) {
      case native.CloseType.Mutual:
        return 'mutual'
      case native.CloseType.Unilateral:
        return 'unilateral'
      case native.CloseType.Unopened:
        return 'unopened'
    }
  }

  function closeCauseOf(cause: CloseCause): ProviderClosedChannel['cause'] {
    switch (cause) {
      case native.CloseCause.Unknown:
        return 'unknown'
      case native.CloseCause.Local:
        return 'local'
      case native.CloseCause.User:
        return 'user'
      case native.CloseCause.Remote:
        return 'remote'
      case native.CloseCause.Protocol:
        return 'protocol'
      case native.CloseCause.Onchain:
        return 'onchain'
    }
  }

  const satAmount = (amount: Msat | AllFunds) =>
    typeof amount === 'string'
      ? new native.SatAmount.Sat({ sat: BigInt(amount) / 1000n })
      : new native.SatAmount.All()

  /**
   * The rate an on-chain move goes out at. CLN refuses one at a speed (its default too) while it
   * has no estimates, as on a network with little traffic ("Cannot estimate fees"): it then pays
   * the floor, which `onchainFees` quotes.
   */
  const rateToPay = async (speed?: NodeFeeRate): Promise<string | undefined> => {
    const { perkb } = await node.feerates()

    return perkb && perkb.opening === undefined ? `${perkb.floor}perkb` : speed
  }

  return {
    assetTransactions: () =>
      call(async () =>
        (await node.listAssetTransactions()).map(tx => ({
          amounts: tx.amounts.map(({ amountMsat, asset }) => ({
            amount: msat(amountMsat),
            providerAssetId: assetIdOf(asset),
          })),
          blockHeight: tx.blockheight === 0 ? null : tx.blockheight,
          fee: msat(tx.feeMsat),
          outputs: tx.outputs.map(({ address, amountMsat, asset }) => ({
            address,
            amount: msat(amountMsat),
            providerAssetId: assetIdOf(asset),
          })),
          time: msOrNull(tx.time),
          txid: tx.txid,
        })),
      ),

    assets: () =>
      call(async () =>
        (await node.listAssets()).map(asset => ({
          isNative: nativeAsset.matches(asset.id),
          name: asset.name,
          // light-app: an asset without a precision has 8 (`core/src/lib.rs` list_assets).
          precision: asset.precision ?? 8,
          price: asset.price
            ? {
                feeBase: msat(asset.price.feeBaseMsat),
                fromProviderAssetId: assetIdOf(asset.price.fromAsset),
                ratePpm: asset.price.ratePpm.toString(),
              }
            : null,
          providerAssetId: assetIdOf(asset.id),
          symbol: asset.symbol,
        })),
      ),

    channels: () =>
      call(async () =>
        (await node.listPeerChannels()).map((channel): ProviderChannel => {
          if (channel.channelId === undefined)
            throw new LightningError('provider', `A channel with ${channel.peerId} has no id.`)

          return {
            ...settlementOf(native, channel),
            feeBase: channel.feeBaseMsat === undefined ? null : msat(channel.feeBaseMsat),
            feePpm: channel.feeProportionalMillionths ?? null,
            fundingOutput: channel.fundingOutnum ?? null,
            fundingTxid: channel.fundingTxid ?? null,
            id: channel.channelId,
            isPrivate: channel.isPrivate ?? null,
            opener: sideOf(native, channel.opener),
            ourReserve: channel.ourReserveMsat === undefined ? null : msat(channel.ourReserveMsat),
            ours: msat(channel.toUsMsat ?? 0n),
            peerConnected: channel.peerConnected,
            peerId: channel.peerId,
            providerAssetId:
              channel.asset === undefined ? nativeAsset.id : assetIdOf(channel.asset),
            receivable: msat(channel.receivableMsat ?? 0n),
            shortChannelId: channel.shortChannelId ?? null,
            spendable: msat(channel.spendableMsat ?? 0n),
            total: channel.totalMsat === undefined ? null : msat(channel.totalMsat),
          }
        }),
      ),

    claimFaucet: providerAssetId =>
      call(async () => {
        const claim = await node.claimFaucet(providerAssetId)

        return {
          address: claim.address,
          amount: msat(claim.amountMsat),
          nextClaimAt: msOrNull(claim.nextClaimAt),
          txid: claim.txid,
        }
      }),

    close: () => node.uniffiDestroy(),

    closeChannel: channelId =>
      call(async (): Promise<CloseChannelResult> => {
        const { closeType, txids } = await node.closeChannel(channelId)

        return { closeType: closeTypeOf(closeType), txids }
      }),

    closedChannels: () =>
      call(async () =>
        (await node.listClosedChannels()).map((channel): ProviderClosedChannel => ({
          cause: closeCauseOf(channel.closeCause),
          closer: channel.closer === undefined ? null : sideOf(native, channel.closer),
          finalToUs: msat(channel.finalToUsMsat),
          fundingTxid: channel.fundingTxid,
          id: channel.channelId,
          isPrivate: channel.isPrivate,
          lastCommitmentTxid: channel.lastCommitmentTxid ?? null,
          opener: sideOf(native, channel.opener),
          peerId: channel.peerId ?? null,
          shortChannelId: channel.shortChannelId ?? null,
          total: msat(channel.totalMsat),
        })),
      ),

    connectPeer: ({ address, nodeId }) =>
      call(async () => {
        const { host, port } =
          address === null ? { host: undefined, port: undefined } : splitAddress(address)

        await node.connectPeer(nodeId, host, port)
      }),

    createInvoice: ({ amount, description, label, options = {}, providerAssetId }) =>
      call(async (): Promise<Extract<ProviderInvoice, { bolt12: null }>> => {
        if (providerAssetId !== nativeAsset.id) {
          if (amount === null)
            throw new LightningError('invalid-request', 'An asset invoice needs an amount.')

          const created = await node.createAssetInvoice(
            providerAssetId,
            BigInt(amount),
            label,
            description,
          )

          return {
            amount,
            bolt11: created.bolt11,
            bolt12: null,
            createdAt: null,
            description,
            expiresAt: null,
            label,
            paidAt: null,
            paymentHash: created.paymentHash,
            preimage: null,
            providerAssetId,
            received: null,
            status: 'unpaid',
            wrapped: created.wrapped,
          }
        }

        const { cltv, exposePrivateChannels, expirySecs, fallback, preimage } = options
        const created = await node.createInvoice({
          amountMsat: amount === null ? undefined : BigInt(amount),
          cltv,
          description,
          // gRPC carries only short channel ids: as light-app, `true` = every private channel the
          // node has, `false` = a filter matching none (`SheetHost.kt:827-835`).
          exposeprivatechannels:
            exposePrivateChannels === true
              ? (await node.listPeerChannels()).flatMap(channel =>
                  channel.isPrivate === true && channel.shortChannelId !== undefined
                    ? [channel.shortChannelId]
                    : [],
                )
              : exposePrivateChannels === false
                ? ['0x0x0']
                : (exposePrivateChannels ?? []),
          expirySecs: expirySecs === undefined ? undefined : BigInt(expirySecs),
          fallbacks: fallback === undefined ? [] : [fallback],
          label,
          preimageHex: preimage,
        })

        return {
          amount,
          bolt11: created.bolt11,
          bolt12: null,
          createdAt: null,
          description,
          expiresAt: msOrNull(created.expiresAt),
          label,
          paidAt: null,
          paymentHash: created.paymentHash,
          preimage: null,
          providerAssetId,
          received: null,
          status: 'unpaid',
          wrapped: null,
        }
      }),

    decode: request =>
      call(async (): Promise<DecodedRequest> => {
        const decoded = await node.decode(request)

        if (
          decoded.valid &&
          (decoded.kind === native.DecodedKind.Bolt12Offer ||
            decoded.kind === native.DecodedKind.Bolt12Invoice)
        ) {
          const isOffer = decoded.kind === native.DecodedKind.Bolt12Offer
          const amount = isOffer ? decoded.offerAmountMsat : decoded.invoiceAmountMsat

          return {
            amount: amount === undefined ? null : msat(amount),
            description: decoded.offerDescription ?? null,
            issuer: decoded.offerIssuer ?? null,
            kind: 'bolt12',
            what: isOffer ? 'offer' : 'invoice',
          }
        }

        if (
          decoded.kind !== native.DecodedKind.Bolt11Invoice ||
          !decoded.valid ||
          decoded.paymentHash === undefined ||
          decoded.payee === undefined
        )
          throw new LightningError('invalid-request', 'Not a valid BOLT11 or BOLT12 request.')

        return {
          amount: decoded.amountMsat === undefined ? null : msat(decoded.amountMsat),
          description: decoded.description ?? null,
          expiresAt:
            decoded.createdAt === undefined || decoded.expiry === undefined
              ? null
              : Number(decoded.createdAt + decoded.expiry) * 1000,
          kind: 'bolt11',
          payee: decoded.payee,
          paymentHash: decoded.paymentHash,
        }
      }),

    emergencyRecoverData: () =>
      call(async () => bytesToHex((await node.getEmergencyRecoverData()).filedata)),

    emergencyReserve: () =>
      call(async () => {
        const reserve = await node.minEmergencyMsat()

        return reserve === undefined ? null : msat(reserve)
      }),

    // The swap service puts in as much, so the channel is twice the amount and its reserve, 1% of
    // the whole, is held on each side.
    estimateChannel: ({ amount, providerAssetId }) => {
      const isNative = providerAssetId === nativeAsset.id
      const ours = BigInt(amount)
      const share = ours / 50n
      const reserve =
        isNative && share < MIN_CHANNEL_RESERVE_MSAT ? MIN_CHANNEL_RESERVE_MSAT : share
      const canReceive = ours - reserve
      const canSend = isNative ? canReceive - CHANNEL_FEE_RESERVE_MSAT : canReceive
      const atLeastZero = (value: bigint) => msat(value > 0n ? value : 0n)

      return { canReceive: atLeastZero(canReceive), canSend: atLeastZero(canSend) }
    },

    faucet: providerAssetId =>
      call(async () => {
        const faucet = await node.getFaucet(providerAssetId)

        return {
          amount: msat(faucet.amountMsat),
          balance: faucet.balanceMsat === undefined ? null : msat(faucet.balanceMsat),
          enabled: faucet.enabled,
          intervalSecs: Number(faucet.intervalSecs),
          nextClaimAt: msOrNull(faucet.nextClaimAt),
          unlimited: faucet.unlimited,
        }
      }),

    funds: () =>
      call(async () => {
        const [funds, assetUtxos, balances] = await Promise.all([
          node.listFunds(false),
          node.listAssetUtxos(),
          node.assetBalances(),
        ])

        return {
          // The asset wallet's own native funds are its fee balance, not node funds.
          feeBalance: msat(balances.assetWalletLbtcMsat),
          outputs: [
            ...funds.outputs
              .filter(output => output.status !== native.OutputStatus.Spent)
              .map(output => ({
                amount: msat(output.amountMsat),
                confirmed: output.status === native.OutputStatus.Confirmed,
                providerAssetId: nativeAsset.id,
                reserved: output.reserved,
                txid: output.txid,
              })),
            ...assetUtxos.flatMap(utxo => {
              const providerAssetId = assetIdOf(utxo.asset)

              return providerAssetId === nativeAsset.id
                ? []
                : [
                    {
                      amount: msat(utxo.amountMsat),
                      confirmed: utxo.confirmations > 0,
                      providerAssetId,
                      reserved: false,
                      txid: utxo.txid,
                    },
                  ]
            }),
          ],
        }
      }),

    info: () =>
      call(async () => {
        const info = await node.getInfo()
        const [address] = info.addresses

        return {
          activeChannels: info.numActiveChannels,
          addresses: info.addresses,
          alias: info.alias === '' ? null : info.alias,
          blockHeight: info.blockheight,
          color: info.color,
          // light-app's connect string (`core/src/lib.rs` get_info).
          connectString: address === undefined ? info.id : `${info.id}@${address}`,
          feesCollected: msat(info.feesCollectedMsat),
          id: info.id,
          inactiveChannels: info.numInactiveChannels,
          network: info.network,
          peers: info.numPeers,
          pendingChannels: info.numPendingChannels,
          version: info.version,
        }
      }),

    invoices: ({ paymentHash } = {}) =>
      call(async () => {
        const [invoices, noted] = await Promise.all([
          node.listInvoices(paymentHash, undefined, undefined, undefined),
          readNotedAssets(node, native.NotedAssetKind.Invoice),
        ])

        // Newest first. An invoice with neither string has no text to show and is left out.
        return invoices
          .sort((a, b) =>
            b.createdIndex > a.createdIndex ? 1 : b.createdIndex < a.createdIndex ? -1 : 0,
          )
          .flatMap((invoice): ProviderInvoice[] => {
            const { bolt11, bolt12 } = invoice
            const text =
              bolt11 !== undefined
                ? { bolt11, bolt12: null }
                : bolt12 !== undefined
                  ? { bolt11: null, bolt12 }
                  : undefined

            if (text === undefined) return []

            const providerAssetId = assetIdOf(
              notedAssetOf(noted, invoice.paymentHash, nativeAsset.id),
            )

            return [
              {
                amount: invoice.amountMsat === undefined ? null : msat(invoice.amountMsat),
                ...text,
                createdAt: null,
                description: invoice.description ?? null,
                expiresAt: msOrNull(invoice.expiresAt),
                label: invoice.label,
                paidAt: msOrNull(invoice.paidAt),
                paymentHash: invoice.paymentHash,
                preimage: invoice.paymentPreimage ?? null,
                providerAssetId,
                received:
                  invoice.amountReceivedMsat === undefined
                    ? null
                    : msat(invoice.amountReceivedMsat),
                status: invoiceStatusOf(invoice.status),
                // As light-app: only the creation answer carries the wrapper; it is not rebuilt.
                wrapped: null,
              },
            ]
          })
      }),

    newAddress: () =>
      call(async () => {
        const { bech32 } = await node.newAddress(native.NodeAddressKind.Bech32)

        if (bech32 === undefined)
          throw new LightningError('provider', 'The node returned no bech32 address.')

        return bech32
      }),

    newAssetAddress: () => call(() => node.newAssetAddress()),

    nodeAlias: nodeId => call(async () => (await node.listNodeAlias(nodeId)) || null),

    onchainFees: () =>
      call(async () => {
        const { perkb } = await node.feerates()

        if (!perkb) return null

        const feeOf = (rate: number, vbytes: number) =>
          msat(BigInt(Math.ceil((rate * vbytes) / 1000)) * 1000n)
        const opening = perkb.opening ?? perkb.floor

        return {
          close: feeOf(perkb.mutualClose ?? perkb.floor, CLOSE_VBYTES),
          open: feeOf(opening, OPEN_VBYTES),
          openIssued: msat(BigInt(feeOf(opening, ISSUED_OPEN_VBYTES)) + ISSUED_CLOSE_RESERVE_MSAT),
          perInput: feeOf(opening, INPUT_VBYTES),
          send: feeOf(opening, SEND_VBYTES),
          sendIssued: feeOf(opening, ISSUED_SEND_VBYTES),
        }
      }),

    openChannel: ({ amount, announce, peerId, providerAssetId }) =>
      call(async () => {
        if (providerAssetId === nativeAsset.id) {
          const { channelId, txid } = await node.fundChannel(
            peerId,
            satAmount(amount),
            announce,
            undefined,
            await rateToPay(),
          )

          return { channelId, txid }
        }

        // Dual-funded: the swap service puts in as much of the asset (plan §7.11).
        const { channelId, txid } = await node.openAssetChannel(
          peerId,
          providerAssetId,
          BigInt(amount),
          undefined,
          announce,
          true,
        )

        return { channelId, txid }
      }),

    pay: input =>
      call(async (): Promise<PaymentResult> => {
        // xpay pays a BOLT11, a BOLT12 invoice, and an offer by fetching its invoice.
        if (input.kind === 'bolt11' || input.kind === 'bolt12') {
          const { amount, options = {}, request } = input
          const paid = await node.xpay({
            amountMsat: amount === undefined ? undefined : BigInt(amount),
            invstring: request,
            layers: options.layers ?? [],
            maxdelay: options.maxDelay,
            maxfeeMsat: options.maxFee === undefined ? undefined : BigInt(options.maxFee),
            partialMsat: options.partial === undefined ? undefined : BigInt(options.partial),
            retryFor: options.retryForSecs,
          })

          // xpay answers only on success; its preimage hashes to the payment hash.
          return {
            fee: msat(paid.amountSentMsat - paid.amountMsat),
            paymentHash: bytesToHex(sha256(hexToBytes(paid.paymentPreimage))),
            preimage: paid.paymentPreimage,
            status: 'complete',
          }
        }

        const paymentHash = paymentHashOf(input.payable, nativeAsset)
        const paid = await node.payAssetInvoice(
          wrappedOf(input.payable, nativeAsset),
          input.tier,
          input.fromProviderAssetId ?? undefined,
        )

        // ember reports `complete` with the preimage; any other status leaves the outcome to the
        // node's payment list.
        return paid.status === 'complete' && paid.paymentPreimage !== ''
          ? { fee: null, paymentHash, preimage: paid.paymentPreimage, status: 'complete' }
          : { paymentHash, status: 'pending' }
      }),

    payments: ({ paymentHash } = {}) =>
      call(async () => {
        const [payments, noted] = await Promise.all([
          node.listPays(paymentHash, undefined, undefined, undefined),
          readNotedAssets(node, native.NotedAssetKind.Pay),
        ])

        return payments.map((payment): ProviderPayment => ({
          amount: payment.amountMsat === undefined ? null : msat(payment.amountMsat),
          bolt11: payment.bolt11 ?? null,
          bolt12: payment.bolt12 ?? null,
          completedAt: msOrNull(payment.completedAt),
          createdAt: Number(payment.createdAt) * 1000,
          description: payment.description || null,
          destination: payment.destination ?? null,
          // Only a completed payment has a fee; other attempts' sums mean nothing.
          fee:
            payment.status !== native.PaymentStatus.Complete || payment.amountMsat === undefined
              ? null
              : msat(payment.amountSentMsat - payment.amountMsat),
          parts: payment.parts === undefined ? null : Number(payment.parts),
          paymentHash: payment.paymentHash,
          preimage: payment.preimage ?? null,
          providerAssetId: assetIdOf(notedAssetOf(noted, payment.paymentHash, nativeAsset.id)),
          sent: msat(payment.amountSentMsat),
          status: paymentStatusOf(payment.status),
        }))
      }),

    phase: () =>
      call(async () => {
        const phase = phaseOf(native, await node.nodePhase())

        // GetNodeInfo wakes a stopped node and never reports it stopped.
        return phase === 'stopped' ? 'unknown' : phase
      }),

    quote: ({ fromProviderAssetId, payable }) =>
      call(async () => {
        const quote = await node.quoteAssetInvoice(
          wrappedOf(payable, nativeAsset),
          fromProviderAssetId ?? undefined,
        )

        return {
          feeBase: msat(quote.feeBaseMsat),
          fromProviderAssetId: assetIdOf(quote.fromAsset),
          ratePpm: quote.ratePpm.toString(),
          tiers: quote.tiers.map(tier => ({
            fromAmount: msat(tier.fromAmountMsat),
            name: tier.name,
            ratePpm: tier.ratePpm.toString(),
          })),
        }
      }),

    routes: input =>
      call(async () => {
        const result = await node.getRoutes({
          amountMsat: BigInt(input.amount),
          destination: input.destination,
          finalCltv: input.finalCltv,
          layers: input.layers,
          maxdelay: input.maxDelay ?? undefined,
          maxfeeMsat: BigInt(input.maxFee),
          source: input.source ?? undefined,
        })

        return {
          probabilityPpm: Number(result.probabilityPpm),
          routes: result.routes.map(route => ({
            amount: msat(route.amountMsat),
            finalCltv: route.finalCltv,
            path: route.path.map(hop => ({
              amount: hop.amountInMsat === undefined ? null : msat(hop.amountInMsat),
              delay: hop.cltvOut ?? null,
              nodeId: hop.nodeIdOut ?? null,
              shortChannelIdDir: hop.shortChannelIdDir,
            })),
            probabilityPpm: Number(route.probabilityPpm),
          })),
        }
      }),

    sendAsset: ({ address, amount, providerAssetId }) =>
      call(async () => ({ txid: await node.sendAsset(address, providerAssetId, BigInt(amount)) })),

    signMessage: message => call(async () => (await node.signMessage(message)).zbase),

    checkMessage: ({ message, pubkey, signature }) =>
      call(async () => {
        const check = await node.checkMessage(message, signature, pubkey ?? undefined)

        return { pubkey: check.pubkey, verified: check.verified }
      }),

    staticBackup: () => call(async () => (await node.staticBackup()).map(bytesToHex)),

    swapService: () =>
      call(async () => {
        const service = await node.swapService()

        return service ? { address: service.addr, nodeId: service.nodeId } : null
      }),

    transactions: () =>
      call(async () =>
        (await node.listTransactions()).map(tx => ({
          blockHeight: tx.blockheight === 0 ? null : tx.blockheight,
          inputs: tx.inputs.map(({ index, txid }) => ({ index, txid })),
          outputs: tx.outputs.map(({ amountMsat, index, isFee }) => ({
            amount: msat(amountMsat),
            index,
            isFee,
          })),
          txid: tx.txid,
        })),
      ),

    utxos: () =>
      call(async () => {
        const [funds, assetUtxos] = await Promise.all([node.listFunds(true), node.listAssetUtxos()])

        return [
          ...funds.outputs.map(output => ({
            address: output.address ?? null,
            amount: msat(output.amountMsat),
            blockHeight: output.blockheight ?? null,
            confirmations: null,
            providerAssetId: nativeAsset.id,
            reserved: output.reserved,
            status: utxoStatusOf(native, output.status),
            txid: output.txid,
            vout: output.output,
            wallet: 'lightning' as const,
          })),
          ...assetUtxos.map(utxo => ({
            address: utxo.address,
            amount: msat(utxo.amountMsat),
            blockHeight: null,
            confirmations: utxo.confirmations,
            providerAssetId: assetIdOf(utxo.asset),
            reserved: false,
            status: utxo.confirmations > 0 ? ('confirmed' as const) : ('unconfirmed' as const),
            txid: utxo.txid,
            vout: utxo.vout,
            wallet: 'assets' as const,
          })),
        ]
      }),

    withdraw: ({ address, amount, feeRate }) =>
      call(async () => ({
        txid: (await node.withdraw(address, satAmount(amount), await rateToPay(feeRate))).txid,
      })),
  }
}

/**
 * A node on ember through the native client (plan §6.2), naming the chain's native asset
 * `nativeAsset`. Ember and CLN types stay inside: the node speaks the contract, msat as decimal
 * strings, times in Unix ms.
 */
export async function connectEmberNode(
  native: EmberNative,
  { device, url }: EmberConnection,
  nativeAsset: ProviderNativeAsset,
): Promise<LightningNode> {
  return createEmberNode(
    native,
    await emberCall(native, () => native.emberConnect(url, device)),
    nativeAsset,
  )
}

/** The node's stored phase, without waking it (ListNodes). */
export async function readEmberNodePhase(
  native: EmberNative,
  { device, url }: EmberConnection,
): Promise<{ phase: ProviderPhase }> {
  const node = await emberCall(native, () => native.emberConnect(url, device))

  try {
    const summary = await emberCall(native, () => node.nodeSummary())

    if (!summary) throw new LightningError('not-found', 'ember lists no node for this device.')

    return { phase: phaseOf(native, summary.phase) }
  } finally {
    node.uniffiDestroy()
  }
}
