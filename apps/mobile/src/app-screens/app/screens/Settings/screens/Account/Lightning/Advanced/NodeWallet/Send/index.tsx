import type { WithdrawReview } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { MoveResult } from '@/app-screens/app/components/MoveResult'
import { NodeAssetsFailed, NodeAssetsLoader } from '@/app-screens/app/components/NodeAssetsLoader'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { type NodeSendDraft, NodeSendForm, type NodeSendMove } from './components/NodeSendForm'
import { NodeSendReview } from './components/NodeSendReview'

type Step =
  | { name: 'form' }
  | { name: 'review'; move: NodeSendMove; review: WithdrawReview }
  | { name: 'result'; txid: string }

/** An on-chain send from the node to any address (light-app `SendChainSheet`, `SendAssetSheet`). */
export default function NodeSend() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Send from the node')}>
      <NodeAssetsLoader>
        {({ assets, isError, refetch }) => {
          if (assets === undefined && isError) return <NodeAssetsFailed onRetry={refetch} />

          if (assets === undefined) {
            return (
              <UiPage scrollEnabled={false}>
                <UiSkeleton label={t('Loading the node wallet')}>
                  <NodeSendSkeleton />
                </UiSkeleton>
              </UiPage>
            )
          }

          return <NodeSendAsset assets={assets} />
        }}
      </NodeAssetsLoader>
    </LightningScreen>
  )
}

/** The send form while the node's funds load: the address, the amount and Continue. */
function NodeSendSkeleton() {
  return (
    <>
      <UiSkeleton.Field />
      <UiSkeleton.Field />
      <UiSkeleton.Button />
    </>
  )
}

function NodeSendAsset({ assets }: { assets: LightningDisplayAsset[] }) {
  const { chain, scope } = useLightningRouteChain()
  const assetId = useAssetIdParam()
  const asset = assets.find(candidate => candidate.assetId === assetId)

  if (!asset)
    return (
      <Redirect
        href={{
          pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet',
          params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
        }}
      />
    )

  return <NodeSendView asset={asset} />
}

function NodeSendView({ asset }: { asset: LightningDisplayAsset }) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const errorMessage = useLightningErrorMessage()
  // What the node can send of the asset, and the fee balance an asset send needs.
  const review = useQuery(
    lightningQueries.withdrawReview(scope, { assetId: asset.assetId, amount: { all: true } }),
  )
  const [draft, setDraft] = useState<NodeSendDraft>({
    values: { address: '', amount: '' },
    sendAll: false,
  })
  const [step, setStep] = useState<Step>({ name: 'form' })

  if (step.name === 'result') {
    return (
      <MoveResult
        title={t('Transaction sent')}
        description={t('Sent to {{network}}. Waiting for the confirmation.', {
          network: chain.name,
        })}
        txid={step.txid}
        onDone={() =>
          router.dismissTo({
            pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet',
            params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
          })
        }
      />
    )
  }

  if (step.name === 'review') {
    return (
      <NodeSendReview
        asset={asset}
        // The reviewed snapshot: a locked review shows what was sent, not the refetched remainder.
        review={step.review}
        move={step.move}
        onBack={() => setStep({ name: 'form' })}
        onSent={txid => setStep({ name: 'result', txid })}
      />
    )
  }

  if (review.data) {
    return (
      <NodeSendForm
        asset={asset}
        review={review.data}
        draft={draft}
        onSubmitted={({ draft: submitted, move }) => {
          setDraft(submitted)
          setStep({ name: 'review', move, review: review.data })
        }}
      />
    )
  }

  return (
    <UiPage isKeyboardAware>
      {(() => {
        if (review.isError) {
          return (
            <UiEmptyError
              title={t("Couldn't read the node's funds")}
              description={errorMessage.ofError(
                review.error,
                t('Something went wrong while reading the node. Try again.'),
              )}
              onRetry={() => void review.refetch()}
            />
          )
        }

        return (
          <UiSkeleton label={t('Loading the node wallet')}>
            <NodeSendSkeleton />
          </UiSkeleton>
        )
      })()}
    </UiPage>
  )
}
