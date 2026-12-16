import { expect, test } from 'bun:test'

import { AccountRegistry } from '../../../accounts/account-registry/AccountRegistry'
import { buildDappAccountScope } from '../../../dapps/dappAccountScope'
import { rejectionOf } from '../../../testing/rejection'
import { createBuiltInLiquidChains } from '../chains/createBuiltInLiquidChains'
import type { LiquidWalletAccount, LiquidWalletBackend } from './backends/LiquidWalletBackend'
import { resolveDappAccount } from './dappAccountScope'

const [CHAIN] = createBuiltInLiquidChains()
const PORTS = { clock: { now: () => 1 }, crypto }

/** Two account groups; each one's index-0 confidential address is `address-<groupIndex>`. */
function setup(granted: 'both' | 'second') {
  const registry = new AccountRegistry(PORTS)
  const { accountModel: root } = registry.createLocalRootAccountModel()
  const [walletId] = Object.values(root.accountGroups).map(group => group.walletId)
  const { accountModel } = registry.createNextAccountGroup({
    accountModel: root,
    walletId: walletId!,
  })
  const groups = Object.values(accountModel.accountGroups).sort(
    (left, right) => (left.groupIndex ?? 0) - (right.groupIndex ?? 0),
  )
  const walletBackend = {
    getAddress: (account: LiquidWalletAccount, index: number) => ({
      address: `address-${account.accountGroupIndex}-${index}`,
      explicit: 'explicit',
    }),
    resolveAccount: async (input: { accountGroupId?: string; accountGroupIndex?: number }) =>
      ({
        accountGroupId: input.accountGroupId,
        accountGroupIndex: input.accountGroupIndex,
        accountIdentifier: `${CHAIN!.id}:dwid-${input.accountGroupIndex}`,
        chainId: CHAIN!.id,
      }) as LiquidWalletAccount,
  } as unknown as LiquidWalletBackend
  const accountScope = buildDappAccountScope({
    accountGroupIds: (granted === 'both' ? groups : groups.slice(1)).map(group => group.id),
    accountModel,
  })

  return {
    resolve: (requested?: string) =>
      resolveDappAccount(
        { accountScope, chain: CHAIN!, keyManagerState: {} as never, walletBackend },
        requested,
      ),
  }
}

test('a dapp sees an account by its CAIP-10 id: the chain and its address at index 0', async () => {
  const { resolve } = setup('both')

  expect((await resolve()).accountIdentifier).toBe(`${CHAIN!.id}:address-0-0`)
})

test('a dapp names a granted account by its CAIP-10 id or by its address', async () => {
  const { resolve } = setup('both')

  expect(await resolve(`${CHAIN!.id}:address-1-0`)).toMatchObject({ accountGroupIndex: 1 })
  expect(await resolve('address-1-0')).toMatchObject({ accountGroupIndex: 1 })
})

test('an account the session does not hold is refused with 4100', async () => {
  const { resolve } = setup('second')

  expect(await rejectionOf(resolve(`${CHAIN!.id}:address-0-0`))).toMatchObject({ code: 4100 })
  expect(await rejectionOf(resolve(`${CHAIN!.id}:dwid-1`))).toMatchObject({ code: 4100 })
  expect(await resolve()).toMatchObject({ accountGroupIndex: 1 })
})
