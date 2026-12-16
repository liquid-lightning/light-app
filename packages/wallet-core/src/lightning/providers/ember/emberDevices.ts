import type { DeviceIdentity } from '@repo/wallet-native'
import { z } from 'zod'

import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import { accountGroupIdSchema } from '../../../key-manager/state/guards'
import { createSecureJsonStore } from '../../../vault/json-store/createSecureJsonStore'
import type { SecureVaultStorage } from '../../../vault/types'
import type { LightningScope } from '../../contract'

export const EMBER_DEVICES_STORAGE_KEY = 'lightning:ember'

/** The device identity ember issued for the scope's node, and the deployment that issued it. */
export type EmberDevice = { endpointId: string; device: DeviceIdentity }

/** The native `DeviceIdentity`, with `notAfterUnix` (seconds) as a JSON number. */
const storedDeviceSchema = z.object({
  caPem: z.string().min(1),
  certPem: z.string().min(1),
  keyPem: z.string().min(1),
  notAfterUnix: z.number().int().nonnegative(),
})

const storedEntrySchema = z.object({
  accountGroupId: accountGroupIdSchema,
  chainId: z.string(),
  device: storedDeviceSchema,
  endpointId: z.string(),
})

const devicesStateSchema = z.object({
  devices: z.array(storedEntrySchema),
  version: z.literal(1),
})

type StoredEntry = z.infer<typeof storedEntrySchema>

type EmberDevicesState = { version: 1; devices: StoredEntry[] }

/** The vault item `lightning:ember`. Reads and writes need an unlocked vault. */
export type EmberDevices = {
  get: (scope: LightningScope) => Promise<EmberDevice | null>
  /** Replaces the scope's device. */
  put: (scope: LightningScope, device: EmberDevice) => Promise<void>
  /** Removes every device of the account group. */
  removeAccount: (accountGroupId: AccountGroupId) => Promise<void>
}

const isEntryOf =
  ({ accountGroupId, chainId }: LightningScope) =>
  (entry: StoredEntry) =>
    entry.accountGroupId === accountGroupId && entry.chainId === chainId

export function createEmberDevices(storage: () => SecureVaultStorage): EmberDevices {
  const store = createSecureJsonStore<EmberDevicesState>({
    key: EMBER_DEVICES_STORAGE_KEY,
    parse: value => devicesStateSchema.parse(value),
    storage,
  })

  return {
    async get(scope) {
      const entry = (await store.get())?.devices.find(isEntryOf(scope))

      if (!entry) return null

      const { notAfterUnix, ...pems } = entry.device

      return {
        device: { ...pems, notAfterUnix: BigInt(notAfterUnix) },
        endpointId: entry.endpointId,
      }
    },

    async put(scope, { device, endpointId }) {
      const isReplaced = isEntryOf(scope)
      const entry: StoredEntry = {
        accountGroupId: scope.accountGroupId,
        chainId: scope.chainId,
        device: {
          caPem: device.caPem,
          certPem: device.certPem,
          keyPem: device.keyPem,
          notAfterUnix: Number(device.notAfterUnix),
        },
        endpointId,
      }

      await store.update(state => ({
        devices: [...(state?.devices ?? []).filter(known => !isReplaced(known)), entry],
        version: 1,
      }))
    },

    async removeAccount(accountGroupId) {
      const state = await store.get()

      if (!state?.devices.some(entry => entry.accountGroupId === accountGroupId)) return

      await store.update(current => ({
        devices: (current?.devices ?? []).filter(entry => entry.accountGroupId !== accountGroupId),
        version: 1,
      }))
    },
  }
}
