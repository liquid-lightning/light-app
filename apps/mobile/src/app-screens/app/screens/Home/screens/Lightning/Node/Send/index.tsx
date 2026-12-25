import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import type { MoveAmount } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveForm'
import {
  type LightningDisplayAsset,
  useLightningAssets,
} from '@/common/lightning/use-lightning-assets'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'

import { NodeAssetLoader, NodeStepSkeleton } from '../components/NodeAssetLoader'
import { AmountStep } from './components/AmountStep'
import { NodeSendResult } from './components/NodeSendResult'
import { NodeSendReview } from './components/NodeSendReview'
import { RecipientStep } from './components/RecipientStep'
import { SendWays } from './components/SendWays'
import type { NodeSendMove } from './node-send'

type Step =
  | { name: 'recipient' }
  | { name: 'amount'; address: string }
  | { name: 'review'; move: NodeSendMove }
  | { name: 'result'; move: NodeSendMove; txid: string }

/**
 * Money out of the node's own on-chain wallet, in one asset (`assetId`): back to the person's
 * wallet, or to any address, step by step as Send does. The choice is `via` in the URL, so back
 * returns to it.
 */
export default function NodeSend() {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { via } = useLocalSearchParams<{ via?: string }>()
  const assetId = useAssetIdParam()
  const { find } = useLightningAssets(scope)
  const [step, setStep] = useState<Step>({ name: 'recipient' })
  const symbol = assetId && find(assetId)?.symbol

  const title = (() => {
    switch (step.name) {
      case 'recipient':
        return t('Send from the node')
      case 'amount':
        return symbol ? t('Send {{symbol}}', { symbol }) : t('Send from the node')
      case 'review':
        return t('Review')
      case 'result':
        return ''
    }
  })()

  return (
    <LightningScreen title={title}>
      <NodeAssetLoader>
        {({ asset, native }) => (
          <NodeSendView
            asset={asset}
            native={native}
            isToAddress={via === 'address'}
            step={step}
            onStep={setStep}
          />
        )}
      </NodeAssetLoader>
    </LightningScreen>
  )
}

type ViewProps = {
  asset: LightningDisplayAsset
  /** What pays the network fee. */
  native: LightningDisplayAsset
  isToAddress: boolean
  step: Step
  onStep: (step: Step) => void
}

function NodeSendView({ asset, native, isToAddress, step, onStep }: ViewProps) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const errorMessage = useLightningErrorMessage()
  // What the node can send of the asset, and the fee balance an issued one needs.
  const review = useQuery(
    lightningQueries.withdrawReview(scope, { assetId: asset.assetId, amount: { all: true } }),
  )
  // Kept while the steps go back and forth.
  const [recipient, setRecipient] = useState('')
  const [amount, setAmount] = useState<MoveAmount>()

  if (step.name === 'review') {
    return (
      <NodeSendReview
        asset={asset}
        native={native}
        move={step.move}
        onBack={() => onStep({ name: 'amount', address: step.move.address })}
        onSent={txid => onStep({ name: 'result', move: step.move, txid })}
      />
    )
  }

  if (step.name === 'result') {
    return <NodeSendResult asset={asset} native={native} move={step.move} txid={step.txid} />
  }

  if (!review.data && review.isError) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't read the node's funds")}
          description={errorMessage.ofError(
            review.error,
            t('Something went wrong while reading the node. Try again.'),
          )}
          onRetry={() => void review.refetch()}
          isRetrying={review.isFetching}
        />
      </UiPage>
    )
  }

  if (!review.data) return <NodeStepSkeleton />

  // A send takes confirmed money only; what is free also counts what is still on its way in.
  const { available, free } = review.data
  const sendable = BigInt(free) < BigInt(available) ? free : available

  if (!isToAddress) return <SendWays asset={asset} free={free} sendable={sendable} />

  switch (step.name) {
    case 'recipient':
      return (
        <RecipientStep
          asset={asset}
          sendable={sendable}
          text={recipient}
          onRead={(request, text) => {
            setRecipient(text)
            // A link's own amount starts the amount over; else it is kept.
            if (request.amount !== null) setAmount(request.amount)
            onStep({ name: 'amount', address: request.address })
          }}
        />
      )
    case 'amount':
      return (
        <AmountStep
          asset={asset}
          native={native}
          address={step.address}
          review={review.data}
          sendable={sendable}
          amount={amount}
          onBack={() => onStep({ name: 'recipient' })}
          onSubmit={next => {
            setAmount(next)
            onStep({
              name: 'review',
              // The reviewed snapshot: it shows what is sent, not what is left after it.
              move: {
                address: step.address,
                amount: next,
                arrives: typeof next === 'string' ? next : sendable,
                fee: review.data.fee,
              },
            })
          }}
        />
      )
  }
}
