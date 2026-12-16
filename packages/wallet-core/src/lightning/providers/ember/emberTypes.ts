import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import type { DeviceIdentity, EmberEndpoint } from '@repo/wallet-native'
import { z } from 'zod'

import type { ChainId } from '../../../chains/ChainRecord'
import type { WalletNative } from '../../../ports'
import type { LightningProviderClient } from '../../contract'
import { LightningError } from '../../errors'

export const EMBER_PROVIDER = 'ember'

/** PEM text of `label` (a regex fragment): one or more blocks, nothing around them. */
function pemSchema(label: string) {
  const block = `-----BEGIN ${label}-----[A-Za-z0-9+/=\\s]+-----END ${label}-----`

  return z.string().regex(new RegExp(`^\\s*(?:${block}\\s*)+$`))
}

/** The gRPC address: `http(s)://host[:port]`, as `https://localhost:50151`. */
const GRPC_URL = /^https?:\/\/(?:[A-Za-z0-9.-]+|\[[0-9A-Fa-f:.]+\])(?::\d{1,5})?\/?$/

/** The native calls, errors and enums the ember adapters use. */
export type EmberNative = Pick<
  WalletNative,
  | 'ChannelSide'
  | 'ChannelState'
  | 'CloseCause'
  | 'CloseType'
  | 'DecodedKind'
  | 'EmberError'
  | 'InvoiceStatus'
  | 'NodeAddressKind'
  | 'NodePhase'
  | 'NotedAssetKind'
  | 'OutputStatus'
  | 'PaymentStatus'
  | 'SatAmount'
  | 'emberConnect'
  | 'emberRecover'
  | 'emberRegister'
>

/**
 * An ember deployment as the native `EmberEndpoint` takes it: the gRPC URL, the deployment's CA,
 * and the app certificate and key (PEM) used for `Register` / `Recover`.
 */
export const emberEndpointDataSchema = z.object({
  appCertPem: pemSchema('CERTIFICATE'),
  appKeyPem: pemSchema('(?:EC |RSA )?PRIVATE KEY'),
  caPem: pemSchema('CERTIFICATE'),
  url: z.string().regex(GRPC_URL),
})

export type EmberEndpointData = z.infer<typeof emberEndpointDataSchema>

/** Where a wallet core runs Lightning (`CreateWalletCoreInput.lightning`). */
export type LightningSetup = {
  /** The ember deployment per chain id; a chain without an entry has no Lightning. */
  endpoints: Readonly<Record<ChainId, EmberEndpointData>>
  /** Replaces the ember client (test seam). */
  client?: LightningProviderClient
}

/** A deployment the client talks to; `id` changes with the URL or the CA. */
export type EmberDeployment = { endpoint: EmberEndpoint; id: string }

/** What a node connection takes: the deployment's URL and this device's identity. */
export type EmberConnection = { url: string; device: DeviceIdentity }

/** The deployment of `data`; rejects malformed data with `invalid-request`. */
export function readEmberDeployment(data: EmberEndpointData): EmberDeployment {
  const parsed = emberEndpointDataSchema.safeParse(data)

  if (!parsed.success)
    throw new LightningError('invalid-request', 'Invalid ember endpoint', { cause: parsed.error })

  const endpoint = parsed.data

  return {
    endpoint,
    id: `${endpoint.url}#${bytesToHex(sha256(utf8ToBytes(endpoint.caPem.trim())))}`,
  }
}
