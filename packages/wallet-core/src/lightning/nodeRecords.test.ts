import { expect, test } from 'bun:test'

import {
  bunCryptoPort,
  createManualClock,
  createMemoryKeyValueStore,
  createMemorySecureKeyStore,
} from '../testing/memoryPorts'
import { rejectionOf } from '../testing/rejection'
import { createSecureVault } from '../vault/createSecureVault'
import {
  createLightningNodeRecords,
  createLightningNodesStore,
  LIGHTNING_NODES_STORAGE_KEY,
  type LightningNodeRecord,
} from './nodeRecords'

const RECORD: LightningNodeRecord = {
  accountGroupId: 'account-group:1',
  backup: { at: 5, emergencyRecover: null, staticBackup: 'backup' },
  chainId: 'liquid:regtest',
  credentials: {
    data: { certPem: 'CERT', keyPem: 'KEY', notAfter: 99 },
    expiresAt: 99_000,
    provider: 'ember',
  },
  custody: 'service',
  derivation: { index: 0, scheme: 'bip85', words: 24 },
  enabledAt: 1,
  endpointId: 'endpoint-1',
  lnNodeId: '02abc',
  provider: 'ember',
  providerNodeId: 'node-1',
  role: 'current',
}

async function setup() {
  const kv = createMemoryKeyValueStore()
  const secureKeys = createMemorySecureKeyStore()
  const vault = createSecureVault({
    clock: createManualClock(),
    crypto: bunCryptoPort,
    kv,
    secureKeys,
  })

  await vault.create()

  return { kv, secureKeys, vault }
}

test('a node record survives a lock and a new instance, encrypted at rest', async () => {
  const { kv, secureKeys, vault } = await setup()

  await createLightningNodeRecords(createLightningNodesStore(vault.storage)).put(RECORD)
  vault.lock()

  expect([...kv.entries.values()].some(value => value.includes('CERT'))).toBe(false)

  const reopened = createSecureVault({
    clock: createManualClock(),
    crypto: bunCryptoPort,
    kv,
    secureKeys,
  })

  await reopened.unlock()

  const records = createLightningNodeRecords(createLightningNodesStore(reopened.storage))

  expect(
    await records.current({ accountGroupId: RECORD.accountGroupId, chainId: RECORD.chainId }),
  ).toEqual(RECORD)
  expect(
    await records.current({ accountGroupId: RECORD.accountGroupId, chainId: 'other' }),
  ).toBeNull()
})

test('put replaces the scope node, update changes it, removeAccount drops the account only', async () => {
  const { vault } = await setup()
  const records = createLightningNodeRecords(createLightningNodesStore(vault.storage))
  const scope = { accountGroupId: RECORD.accountGroupId, chainId: RECORD.chainId }
  const other = { ...RECORD, accountGroupId: 'account-group:2' as const }

  await records.put(RECORD)
  await records.put(other)
  await records.put({ ...RECORD, providerNodeId: 'node-2' })
  await records.update(scope, record => ({ ...record, lnNodeId: '03def' }))

  expect(await records.current(scope)).toEqual({
    ...RECORD,
    lnNodeId: '03def',
    providerNodeId: 'node-2',
  })

  await records.removeAccount(RECORD.accountGroupId)

  expect(await records.current(scope)).toBeNull()
  expect(await records.current({ ...scope, accountGroupId: other.accountGroupId })).toEqual(other)
})

test('an invalid stored item is rejected, not read as empty', async () => {
  const { vault } = await setup()

  await vault
    .storage()
    .setItem(LIGHTNING_NODES_STORAGE_KEY, JSON.stringify({ nodes: [{}], version: 1 }))

  const records = createLightningNodeRecords(createLightningNodesStore(vault.storage))

  expect(
    await rejectionOf(records.current({ accountGroupId: 'account-group:1', chainId: 'x' })),
  ).toBeInstanceOf(Error)
})
