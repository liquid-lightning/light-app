import { describe, expect, mock, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import type { DappRequester } from '../../../../dapps/contract'
import { rejectionOf } from '../../../../testing/rejection'
import { createWalletMethodRuntime } from '../../../../wallet-methods/createWalletMethod'
import { createBuiltInLiquidChains } from '../../chains/createBuiltInLiquidChains'
import { getLiquidIdentityPublicKey } from './getIdentityPublicKey'
import { getLiquidIdentitySharedKey } from './getIdentitySharedKey'
import { signLiquidIdentity } from './signIdentity'

const [CHAIN] = createBuiltInLiquidChains()
const ATTESTED = 'https://app.example'
const CLAIMED = 'https://claimed.example'

const requester = (validation: DappRequester['verified']['validation']): DappRequester => ({
  metadata: { icons: [], name: 'Example', url: CLAIMED },
  // sign-client reports no origin when Verify could not attest one.
  verified: { origin: validation === 'UNKNOWN' ? '' : ATTESTED, validation },
})

const METHODS = [
  { method: getLiquidIdentityPublicKey, params: {} },
  {
    method: getLiquidIdentitySharedKey,
    params: {
      kdf: 'hkdf-sha256',
      kdfInfo: 'ab',
      kdfSalt: '',
      theirPublicKey: `04${'11'.repeat(64)}`,
    },
  },
  { method: signLiquidIdentity, params: { challenge: 'ab'.repeat(32) } },
] as const

function call(
  { method, params }: (typeof METHODS)[number],
  identity: string,
  validation: DappRequester['verified']['validation'],
) {
  const asked = mock(async () => ({ approved: true }))
  const used = mock(async () => 'done')
  const context = {
    // A pre-approval changes nothing about which origin an identity belongs to.
    authorization: { isGranted: () => true },
    chain: CHAIN!,
    confirm: asked,
    identityBackend: { getIdentityPublicKey: used, getIdentitySharedKey: used, signIdentity: used },
    keyManagerState: {},
    requester: requester(validation),
  } as never
  const runtime = createWalletMethodRuntime({ warn: mock() } as unknown as Logger)

  return {
    asked,
    result: method(
      { curve: 'nist256p1', identity, ...params },
      context,
      runtime,
    ) as Promise<unknown>,
    used,
  }
}

describe.each(METHODS.map(entry => [entry.method.id, entry] as const))('%s', (_id, entry) => {
  test('serves an identity of the origin Verify found VALID', async () => {
    const { result } = call(entry, `${ATTESTED}/login`, 'VALID')

    expect(await result).toBe('done')
  })

  test('binds an INVALID request to its attested origin, never to the url it claims', async () => {
    expect(await call(entry, `${ATTESTED}/login`, 'INVALID').result).toBe('done')

    const claimed = call(entry, `${CLAIMED}/login`, 'INVALID')

    expect(await rejectionOf(claimed.result)).toMatchObject({
      data: { reason: 'identity_origin_mismatch' },
    })
    expect(claimed.used).not.toHaveBeenCalled()
  })

  test('refuses with 4100 before any prompt when no origin is attested', async () => {
    for (const identity of [`${CLAIMED}/login`, 'https:']) {
      const { asked, result, used } = call(entry, identity, 'UNKNOWN')

      expect(await rejectionOf(result)).toMatchObject({ code: 4100 })
      expect(asked).not.toHaveBeenCalled()
      expect(used).not.toHaveBeenCalled()
    }
  })
})
