import { LightningError, type OpenChannelPlan } from '@repo/wallet-core'
import type { Meta } from '@storybook/react-native'
import type { QueryClient } from '@tanstack/react-query'
import type { Href } from 'expo-router'

import { lightningQueries } from '@/api/modules/lightning'
import { appStory } from '@/storybook/app-story'
import { seedLightningOn } from '@/storybook/fixtures/lightning'
import {
  lbtcAssetIdFixture,
  liquidScopeFixture,
  liquidTestnetFixture,
  seedHoldings,
  seedSelection,
  usdtAssetIdFixture,
} from '@/storybook/fixtures/wallet'
import { seedQueryError } from '@/storybook/query-cache'

export default {} satisfies Meta

const routeOf = (assetId: string, amount?: string): Href => ({
  pathname: '/lightning/[chainId]/open-channel',
  params: { chainId: liquidTestnetFixture.id, assetId, ...(amount && { amount }) },
})

/** An L-BTC channel of 0.001 opened from a node with nothing free: the wallet brings it all. */
const fromWalletPlan: OpenChannelPlan = {
  assetId: lbtcAssetIdFixture,
  amount: '100000000',
  free: '0',
  fromNode: '0',
  fromWallet: '125344000',
  reserve: '25000000',
  feeBalance: null,
  steps: [
    { kind: 'top-up', assetId: lbtcAssetIdFixture, amount: '125344000', fee: '26000', from: null },
    { kind: 'open', assetId: lbtcAssetIdFixture, amount: '100000000', fee: '273000', from: null },
  ],
  fee: '299000',
  canSend: '91160000',
  canReceive: '98000000',
}

/** The node has it all. */
const fromNodePlan: OpenChannelPlan = {
  ...fromWalletPlan,
  amount: '20000000',
  free: '24740000',
  fromNode: '20000000',
  fromWallet: '0',
  reserve: '0',
  steps: fromWalletPlan.steps.slice(1),
  fee: '273000',
  canSend: '12614000',
  canReceive: '19454000',
}

/** A USDt channel of 10: half on the node, half in the wallet, its fee balance short. */
const issuedPlan: OpenChannelPlan = {
  assetId: usdtAssetIdFixture,
  amount: '1000000000000',
  free: '500000000000',
  fromNode: '500000000000',
  fromWallet: '500000000000',
  reserve: '0',
  feeBalance: { amount: '5000000', from: 'node' },
  steps: [
    {
      kind: 'top-up',
      assetId: usdtAssetIdFixture,
      amount: '500000000000',
      fee: '37000',
      from: null,
    },
    {
      kind: 'fee-balance',
      assetId: lbtcAssetIdFixture,
      amount: '5000000',
      fee: '260000',
      from: 'node',
    },
    {
      kind: 'open',
      assetId: usdtAssetIdFixture,
      amount: '1000000000000',
      fee: '368000',
      from: null,
    },
  ],
  fee: '665000',
  canSend: '980000000000',
  canReceive: '980000000000',
}

/** A wallet that holds less than the plan takes from it. */
const tooMuchPlan: OpenChannelPlan = {
  ...fromWalletPlan,
  amount: '5000000000',
  fromWallet: '5025344000',
  steps: fromWalletPlan.steps.map(step => ({
    ...step,
    amount: step.kind === 'top-up' ? '5025344000' : '5000000000',
    fee: null,
  })),
  fee: null,
  canSend: '4893160000',
  canReceive: '4900000000',
}

function seedNode(client: QueryClient) {
  seedSelection(client)
  seedHoldings(client)
  seedLightningOn(client)
}

const planKey = ({ amount, assetId }: Pick<OpenChannelPlan, 'amount' | 'assetId'>) =>
  lightningQueries.openPlan(liquidScopeFixture, { amount, assetId }).queryKey

/** The page with `plan`'s amount typed. */
const planStory = (plan: OpenChannelPlan) =>
  appStory({
    route: routeOf(plan.assetId, plan.amount),
    cache: client => {
      seedNode(client)
      client.setQueryData(planKey(plan), plan)
    },
  })

/** Nothing typed yet: what is free on the node. */
export const Default = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => {
    seedNode(client)
    const empty = { ...fromNodePlan, amount: '1000' }
    client.setQueryData(planKey(empty), empty)
  },
})

/** The first channel: the wallet brings the amount and the reserve. */
export const FromWallet = planStory(fromWalletPlan)

export const FromNode = planStory(fromNodePlan)

export const IssuedAsset = planStory(issuedPlan)

export const NotEnough = planStory(tooMuchPlan)

/** The node did not answer what an opening would take. */
export const PlanFailed = appStory({
  route: routeOf(lbtcAssetIdFixture, '100000000'),
  cache: client => {
    seedNode(client)
    seedQueryError(
      client,
      lightningQueries.openPlan(liquidScopeFixture, {
        amount: '100000000',
        assetId: lbtcAssetIdFixture,
      }),
      new LightningError('unavailable', 'The node did not answer'),
    )
  },
})

/** The wallet's balances are still being read. */
export const Loading = appStory({
  route: routeOf(lbtcAssetIdFixture),
  cache: client => {
    seedSelection(client)
    seedLightningOn(client)
  },
})
