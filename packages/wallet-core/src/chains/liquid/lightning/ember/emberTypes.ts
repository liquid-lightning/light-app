import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import type { DeviceIdentity, EmberEndpoint } from '@repo/liquid-native'
import { z } from 'zod'

import type { NodeCredentials, ProviderEndpoint } from '../../../../lightning/contract'
import { LightningError } from '../../../../lightning/errors'
import type { LiquidNative } from '../../../../ports'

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
  LiquidNative,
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

/**
 * The device identity ember issued for one node, as the native `DeviceIdentity` holds it, with
 * `notAfterUnix` (seconds) as a JSON number.
 */
export const emberCredentialsDataSchema = z.object({
  caPem: z.string().min(1),
  certPem: z.string().min(1),
  keyPem: z.string().min(1),
  notAfterUnix: z.number().int().nonnegative(),
})

export type EmberCredentialsData = z.infer<typeof emberCredentialsDataSchema>

function readEndpointData(data: unknown): EmberEndpointData {
  const parsed = emberEndpointDataSchema.safeParse(data)

  if (!parsed.success)
    throw new LightningError('invalid-request', 'Invalid ember endpoint', { cause: parsed.error })

  return parsed.data
}

/**
 * The endpoint of an ember deployment, for `LightningSetup.endpoints`; its `id` changes with the
 * URL or the CA. Rejects malformed data with `invalid-request`.
 */
export function createEmberEndpoint(data: EmberEndpointData): ProviderEndpoint {
  const { caPem, url } = readEndpointData(data)

  return {
    data,
    id: `${url}#${bytesToHex(sha256(utf8ToBytes(caPem.trim())))}`,
    provider: EMBER_PROVIDER,
  }
}

export function readEmberEndpoint(endpoint: ProviderEndpoint): EmberEndpoint {
  if (endpoint.provider !== EMBER_PROVIDER)
    throw new LightningError('invalid-request', `Not an ember endpoint: ${endpoint.provider}`)

  return readEndpointData(endpoint.data)
}

export function emberCredentials(device: DeviceIdentity): NodeCredentials {
  const notAfterUnix = Number(device.notAfterUnix)
  const data: EmberCredentialsData = {
    caPem: device.caPem,
    certPem: device.certPem,
    keyPem: device.keyPem,
    notAfterUnix,
  }

  return { data, expiresAt: notAfterUnix * 1000, provider: EMBER_PROVIDER }
}

/** The stored device identity; unreadable credentials reject with `credentials`. */
export function readEmberCredentials(credentials: NodeCredentials): DeviceIdentity {
  if (credentials.provider !== EMBER_PROVIDER)
    throw new LightningError('invalid-request', `Not ember credentials: ${credentials.provider}`)

  const parsed = emberCredentialsDataSchema.safeParse(credentials.data)

  if (!parsed.success)
    throw new LightningError('credentials', 'Invalid ember credentials', { cause: parsed.error })

  const { notAfterUnix, ...pems } = parsed.data

  return { ...pems, notAfterUnix: BigInt(notAfterUnix) }
}
