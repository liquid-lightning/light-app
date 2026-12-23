import type { Holding, PayableRequest } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { createIdempotencyKey } from '@/api/idempotency-key'
import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { isEmptied, positionOf } from '@/app-screens/app/screens/Home/holdings'

import type { ChainTarget } from './chain-target'
import { type AmountDraft, AmountStep } from './components/AmountStep'
import { HoldingsPlaceholder } from './components/HoldingsPlaceholder'
import { LightningReview } from './components/LightningReview'
import { type RecipientDraft, RecipientStep } from './components/RecipientStep'
import { type SentTransfer, SendResult } from './components/SendResult'
import { type ReviewedTransfer, SendReview } from './components/SendReview'

type Step =
  | { name: 'recipient' }
  | { name: 'amount'; target: ChainTarget }
  | { name: 'review'; reviewed: ReviewedTransfer }
  | { name: 'result'; sent: SentTransfer }
  | { name: 'lightning-review'; request: PayableRequest; lightningChain: ScopedChain }

const NO_AMOUNT: AmountDraft = { amount: undefined, sendAll: false }

/**
 * Sends a holding of the account, on any family's selected network: to whom, how much, its
 * review, then the receipt. The recipient decides how it goes: on-chain to an address, or over
 * Lightning to a request, which names its own amount.
 */
export default function Send() {
  const requestedAssetId = useAssetIdParam()
  const holdings = useQuery(walletQueries.holdings(useWalletSelection()))
  // Each network lists its native asset first; a token already spent has nothing to send, unless
  // the person came from its page.
  const [firstAsset, ...otherAssets] = (holdings.data?.assets ?? []).filter(
    holding => !isEmptied(holding) || holding.assetId === requestedAssetId,
  )

  // Until a source read the account's assets there is nothing to send, only how the reads go.
  if (!firstAsset) return <HoldingsPlaceholder holdings={holdings} />

  return <SendFlow assets={[firstAsset, ...otherAssets]} requestedAssetId={requestedAssetId} />
}

type FlowProps = {
  /** The account's holdings, each network's native asset first. */
  assets: readonly [Holding, ...Holding[]]
  /** Preselected when it is one of `assets`. */
  requestedAssetId: string | undefined
}

function SendFlow({ assets, requestedAssetId }: FlowProps) {
  const { selected } = useWalletSelection()
  // A request to fill in, such as an invoice whose payment failed; a scanned one goes on by itself.
  const { recipient: requested, continues } = useLocalSearchParams<{
    recipient?: string
    continues?: 'true'
  }>()
  const [isContinuing, setIsContinuing] = useState(continues === 'true')
  const [recipient, setRecipient] = useState<RecipientDraft>(() => ({
    assetId: assets.find(asset => asset.assetId === requestedAssetId)?.assetId ?? assets[0].assetId,
    recipient: requested ?? '',
  }))
  const [amount, setAmount] = useState<AmountDraft>(NO_AMOUNT)
  const [step, setStep] = useState<Step>({ name: 'recipient' })

  // Every holding is of a selected network: the account's on its chain.
  const scopedChainOf = (holding: Holding) => {
    const scopedChain = selected.find(({ chain }) => chain.id === holding.chainId)

    if (!scopedChain) throw new Error('Send lists the holdings of the selected networks only')

    return scopedChain
  }

  const targetOf = (holding: Holding, address: string): ChainTarget => {
    const native = assets.find(({ chainId, isNative }) => isNative && chainId === holding.chainId)
    const feeAsset = native && positionOf(native, 'onchain')?.asset
    const asset = positionOf(holding, 'onchain')?.asset

    // Only a holding of the wallet's own is read as a target, on a network it has then read.
    if (!asset || !feeAsset) throw new Error('A synced network lists its native asset')

    return { address, asset, feeAsset, holding, scopedChain: scopedChainOf(holding) }
  }

  switch (step.name) {
    case 'recipient':
      return (
        <RecipientStep
          assets={assets}
          scopedChainOf={scopedChainOf}
          draft={recipient}
          continuesOnMount={isContinuing}
          onAddress={({ holding, address, amount: asked }, draft) => {
            setIsContinuing(false)
            // Another asset or a link's own amount starts the amount over; else it is kept.
            if (asked !== undefined || draft.assetId !== recipient.assetId) {
              setAmount({ amount: asked, sendAll: false })
            }
            setRecipient(draft)
            setStep({ name: 'amount', target: targetOf(holding, address) })
          }}
          onLightningRequest={(target, draft) => {
            setIsContinuing(false)
            setRecipient(draft)
            setStep({ name: 'lightning-review', ...target })
          }}
        />
      )
    case 'amount':
      return (
        <AmountStep
          target={step.target}
          draft={amount}
          onBack={() => setStep({ name: 'recipient' })}
          onInspected={(input, review) => {
            setAmount({ amount: input.amount, sendAll: input.sendAll === true })
            // Every quote is a transfer of its own: a new key, so it is sent at most once.
            setStep({
              name: 'review',
              reviewed: {
                target: step.target,
                input,
                review,
                idempotencyKey: createIdempotencyKey(),
              },
            })
          }}
        />
      )
    case 'review':
      return (
        <SendReview
          reviewed={step.reviewed}
          onBack={() => setStep({ name: 'amount', target: step.reviewed.target })}
          onSent={sent =>
            setStep({ name: 'result', sent: { ...sent, target: step.reviewed.target } })
          }
        />
      )
    case 'result':
      return <SendResult sent={step.sent} />
    case 'lightning-review':
      return (
        <LightningReview
          request={step.request}
          lightningChain={step.lightningChain}
          onBack={() => setStep({ name: 'recipient' })}
        />
      )
  }
}
