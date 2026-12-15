import type {
  DeviceIdentity,
  EmberEndpoint,
  EmberError_Tags,
  EmberNodeLike,
  NodeAttachment,
} from '@repo/liquid-native'

import type { EmberNative } from '../emberTypes'

// The native enums in their generated order (`liquid_native.ts`), without loading the binary.
enum ChannelSide {
  Local,
  Remote,
}
export enum StubChannelState {
  Openingd,
  ChanneldAwaitingLockin,
  ChanneldNormal,
  ChanneldShuttingDown,
  ClosingdSigexchange,
  ClosingdComplete,
  AwaitingUnilateral,
  FundingSpendSeen,
  Onchain,
  DualopendOpenInit,
  DualopendAwaitingLockin,
  ChanneldAwaitingSplice,
  DualopendOpenCommitted,
  DualopendOpenCommittReady,
  Closed,
}
enum CloseCause {
  Unknown,
  Local,
  User,
  Remote,
  Protocol,
  Onchain,
}
enum CloseType {
  Mutual,
  Unilateral,
  Unopened,
}
export enum StubDecodedKind {
  Bolt12Offer,
  Bolt12Invoice,
  Bolt12InvoiceRequest,
  Bolt11Invoice,
  Rune,
  EmergencyRecover,
  Bolt12PayerProof,
}
export enum StubInvoiceStatus {
  Unpaid,
  Paid,
  Expired,
}
enum NodeAddressKind {
  Bech32,
  P2tr,
  All,
}
export enum StubNodePhase {
  Unspecified,
  Provisioning,
  Running,
  Stopped,
  Failed,
  Deleting,
}
export enum StubNotedAssetKind {
  Invoice,
  Pay,
}
export enum StubOutputStatus {
  Unconfirmed,
  Confirmed,
  Spent,
  Immature,
}
export enum StubPaymentStatus {
  Pending,
  Failed,
  Complete,
}

/** A native `EmberError` as the generated bindings shape it: a variant tag and its message. */
export class StubEmberError extends Error {
  constructor(
    readonly tag: `${EmberError_Tags}`,
    readonly inner: { msg: string },
  ) {
    super(`EmberError.${tag}`)
  }
}

export const emberError = (tag: `${EmberError_Tags}`, msg = `${tag} from ember`) =>
  new StubEmberError(tag, { msg })

class SatAmountSat {
  readonly tag = 'Sat'

  constructor(readonly inner: { sat: bigint }) {}
}

class SatAmountAll {
  readonly tag = 'All'
}

/** Node methods answering with stub enums and plain records. */
type StubNode = Partial<
  Record<Exclude<keyof EmberNodeLike, 'uniffiDestroy'>, (...args: never[]) => Promise<unknown>>
>

/**
 * The native module's ember surface, for tests: `recover` / `register` / `connect` answer as given,
 * `node` builds the node each `emberConnect` returns. `destroyed` counts closed nodes.
 */
export function createStubEmberNative({
  connect,
  node = {},
  recover,
  register,
}: {
  recover?: (endpoint: EmberEndpoint, nodeMnemonic: string) => Promise<NodeAttachment>
  register?: (
    endpoint: EmberEndpoint,
    nodeMnemonic: string,
    network: string,
  ) => Promise<NodeAttachment>
  connect?: (url: string, device: DeviceIdentity) => void
  node?: StubNode
} = {}) {
  const state = { destroyed: 0 }
  const unexpected = (name: string) => async () => {
    throw new Error(`Unexpected native call: ${name}`)
  }

  const native = {
    ChannelSide,
    ChannelState: StubChannelState,
    CloseCause,
    CloseType,
    DecodedKind: StubDecodedKind,
    EmberError: { instanceOf: (error: unknown) => error instanceof StubEmberError },
    InvoiceStatus: StubInvoiceStatus,
    NodeAddressKind,
    NodePhase: StubNodePhase,
    NotedAssetKind: StubNotedAssetKind,
    OutputStatus: StubOutputStatus,
    PaymentStatus: StubPaymentStatus,
    SatAmount: { All: SatAmountAll, Sat: SatAmountSat },
    emberConnect: async (url: string, device: DeviceIdentity) => {
      connect?.(url, device)

      return new Proxy(node, {
        get(target, key: string) {
          // Not a thenable: an async function returns it as is.
          if (key === 'then') return undefined

          if (key === 'uniffiDestroy')
            return () => {
              state.destroyed += 1
            }

          return target[key as keyof StubNode] ?? unexpected(key)
        },
      })
    },
    emberRecover: recover ?? unexpected('emberRecover'),
    emberRegister: register ?? unexpected('emberRegister'),
  } as unknown as EmberNative

  return { native, state }
}

/** A PEM block of `label` around `body` (any text, base64-encoded). */
export const stubPem = (label: string, body: string) =>
  `-----BEGIN ${label}-----\n${btoa(body)}\n-----END ${label}-----\n`

export const STUB_ENDPOINT_DATA = {
  appCertPem: stubPem('CERTIFICATE', 'app cert'),
  appKeyPem: stubPem('PRIVATE KEY', 'app key'),
  caPem: stubPem('CERTIFICATE', 'ca'),
  url: 'https://ember.test:50051',
}

export const stubDevice = (serial: string, notAfterUnix = 1_900_000_000n): DeviceIdentity => ({
  caPem: 'CA',
  certPem: `CERT ${serial}`,
  keyPem: `KEY ${serial}`,
  notAfterUnix,
})
