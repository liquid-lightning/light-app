import { expect, mock, test } from 'bun:test'

import type { Logger } from '@repo/logger'

import { signLiquidPset } from '.'
import { rejectionOf } from '../../../../../testing/rejection'
import { createWalletMethodRuntime } from '../../../../../wallet-methods/createWalletMethod'
import { DENY_ALL_AUTHORIZATION } from '../../../../../wallet-rpc/types'
import { createBuiltInLiquidChains } from '../../../chains/createBuiltInLiquidChains'
import { resolveUnlockedLiquidChain } from '../../../chains/resolveLiquidChain'
import { LIQUID_TESTNET_CHAIN_ID } from '../../../domain/LiquidChain'
import type { LiquidSignPsetReview } from '../../../domain/pset/types'

const INPUTS: LiquidSignPsetReview['inputs'] = [
  { index: 0, owned: false, sighashType: 1 },
  { index: 1, owned: true, sighashType: 0x83 },
]

const logger = { warn: mock() } as unknown as Logger

async function request(signInputs: { index: number; sighashTypes?: number[] }[]) {
  let prompted = false
  const chain = await resolveUnlockedLiquidChain(
    {
      builtInChains: createBuiltInLiquidChains(),
      chainStore: { getUnlockedChainRecord: async () => null },
    },
    LIQUID_TESTNET_CHAIN_ID,
  )
  const context = {
    authorization: DENY_ALL_AUTHORIZATION,
    chain,
    // Like the real confirmation host: it waits for the review, and fails with it when the review refuses.
    confirm: async (review: Promise<unknown>) => {
      await review
      prompted = true

      return { approved: false }
    },
    keyManagerState: {},
    walletBackend: {
      blindAndInspectPset: async () => ({
        fees: [],
        inputs: INPUTS,
        issuances: [],
        netEffect: [],
        outputs: [],
        pset: 'reviewed',
      }),
      resolveAccount: async () => ({}),
      syncAccount: async () => {},
    },
  } as never
  const result = signLiquidPset(
    { pset: 'dapp', signInputs: signInputs.map(input => ({ address: 'a', ...input })) },
    context,
    createWalletMethodRuntime(logger),
  )

  return { prompted: () => prompted, result }
}

test.each([
  ["The input at index 0 is not this account's", 0],
  ['The input at index 1 uses sighash 131', 1],
  ['The transaction has no input at index 5', 5],
])('refuses instead of asking for approval: %s', async (refusal, index) => {
  const asked = await request([{ index }])

  expect(await rejectionOf(asked.result)).toMatchObject({
    message: expect.stringContaining(refusal),
  })
  expect(asked.prompted()).toBe(false)
})

test("asks the user once each listed input is this account's and its sighash was declared", async () => {
  const asked = await request([{ index: 1, sighashTypes: [0x83] }])

  expect(await rejectionOf(asked.result)).toBeInstanceOf(Error)
  expect(asked.prompted()).toBe(true)
})
