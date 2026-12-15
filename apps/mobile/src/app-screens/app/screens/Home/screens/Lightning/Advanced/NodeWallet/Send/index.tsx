import type { WithdrawReview } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { MoveResult } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveResult'
import {
  RegionFailed,
  RegionLoading,
  SkeletonButton,
  SkeletonField,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'

import { NodeAssetsLoader } from '../../components/NodeAssetsLoader'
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
      <NodeAssetsLoader skeleton={<NodeSendSkeleton />}>
        {assets => <NodeSendAsset assets={assets} />}
      </NodeAssetsLoader>
    </LightningScreen>
  )
}

/** The send form while the node's funds load: the address, the amount and Continue. */
function NodeSendSkeleton() {
  return (
    <>
      <SkeletonField />
      <SkeletonField />
      <SkeletonButton />
    </>
  )
}

function NodeSendAsset({ assets }: { assets: LightningDisplayAsset[] }) {
  const rawAssetId = useAssetIdParam()
  const asset = assets.find(candidate => candidate.rawAssetId === rawAssetId)

  if (!asset) return <Redirect href='/lightning/advanced/node-wallet' />

  return <NodeSendView asset={asset} />
}

function NodeSendView({ asset }: { asset: LightningDisplayAsset }) {
  const { t } = useTranslation()
  const { chain, scope } = useHome()
  const errorMessage = useLightningErrorMessage()
  // What the node can send of the asset, and the fee balance an asset send needs.
  const review = useQuery(
    lightningQueries.withdrawReview(scope, { rawAssetId: asset.rawAssetId, amount: { all: true } }),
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
        onDone={() => router.dismissTo('/lightning/advanced/node-wallet')}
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
    <PageFrame>
      {(() => {
        if (review.isError) {
          return (
            <RegionFailed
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
          <RegionLoading label={t('Loading the node wallet')}>
            <NodeSendSkeleton />
          </RegionLoading>
        )
      })()}
    </PageFrame>
  )
}
