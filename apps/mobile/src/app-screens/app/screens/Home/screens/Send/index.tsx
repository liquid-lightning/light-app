import type { PayableRequest } from '@repo/wallet-core'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { createIdempotencyKey } from '@/api/idempotency-key'
import type { ScopedChain } from '@/api/modules/wallet'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { isEmptied, positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useTokens } from '@/app-screens/app/screens/Home/hooks/use-tokens'
import {
  type HeldPlace,
  heldPlacesOf,
  type Token,
  tokenWith,
} from '@/app-screens/app/screens/Home/tokens'

import type { ChainTarget } from './chain-target'
import { type AmountDraft, AmountStep } from './components/AmountStep'
import { HoldingsPlaceholder } from './components/HoldingsPlaceholder'
import { LightningReview } from './components/LightningReview'
import { type RecipientDraft, RecipientStep } from './components/RecipientStep'
import { type SentTransfer, SendResult } from './components/SendResult'
import { type ReviewedTransfer, SendReview } from './components/SendReview'
import { onlyAssetOf } from './send-places'

type Step =
  | { name: 'recipient' }
  | { name: 'amount'; target: ChainTarget }
  | { name: 'review'; reviewed: ReviewedTransfer }
  | { name: 'result'; sent: SentTransfer }
  | { name: 'lightning-review'; request: PayableRequest; lightningChain: ScopedChain }

const NO_AMOUNT: AmountDraft = { amount: undefined, sendAll: false }

/**
 * Sends a token of the account: on which network, when it is on several, to whom, how much, its
 * review, then the receipt. The recipient decides how it goes: on-chain to an address, or over
 * Lightning to a request, which names its own amount. Neither picks the network or the token:
 * addresses of different networks can look the same.
 */
export default function Send() {
  const requestedAssetId = useAssetIdParam()
  const { tokens, holdings } = useTokens()
  // Each network lists its native asset first; a token already spent has nothing to send, unless
  // the person came from its page.
  const requested = tokenWith(tokens, requestedAssetId)
  const [firstToken, ...otherTokens] = tokens.filter(
    token => token === requested || heldPlacesOf(token).some(({ holding }) => !isEmptied(holding)),
  )

  // Until a source read the account's assets there is nothing to send, only how the reads go.
  if (!firstToken) return <HoldingsPlaceholder holdings={holdings} />

  return <SendFlow tokens={[firstToken, ...otherTokens]} requestedAssetId={requestedAssetId} />
}

type FlowProps = {
  /** The account's tokens, each network's native asset first. */
  tokens: readonly [Token, ...Token[]]
  /** Preselects its token; with a recipient to fill in, its network too. */
  requestedAssetId: string | undefined
}

function SendFlow({ tokens, requestedAssetId }: FlowProps) {
  // A request to fill in, such as an invoice whose payment failed; a scanned one goes on by itself.
  const { recipient: requested, continues } = useLocalSearchParams<{
    recipient?: string
    continues?: 'true'
  }>()
  const [isContinuing, setIsContinuing] = useState(continues === 'true')
  const [recipient, setRecipient] = useState<RecipientDraft>(() => {
    const asked = tokenWith(tokens, requestedAssetId)
    // A recipient with no asset came from Home's scanner, where nothing was picked: neither here.
    const token = asked ?? (requested !== undefined && tokens.length > 1 ? undefined : tokens[0])

    return {
      tokenId: token?.id ?? null,
      assetId:
        asked && requested !== undefined && requestedAssetId !== undefined
          ? requestedAssetId
          : ((token && onlyAssetOf(token)) ?? null),
      recipient: requested ?? '',
    }
  })
  const [amount, setAmount] = useState<AmountDraft>(NO_AMOUNT)
  const [step, setStep] = useState<Step>({ name: 'recipient' })

  const targetOf = (token: Token, place: HeldPlace, address: string): ChainTarget => {
    const { holding, scopedChain } = place
    const native = tokens
      .flatMap(heldPlacesOf)
      .find(({ holding: { chainId, isNative } }) => isNative && chainId === holding.chainId)
    const feeAsset = native && positionOf(native.holding, 'onchain')?.asset
    const asset = positionOf(holding, 'onchain')?.asset

    // Only a holding of the wallet's own is read as a target, on a network it has then read.
    if (!asset || !feeAsset) throw new Error('A synced network lists its native asset')

    return { address, asset, feeAsset, holding, scopedChain, token }
  }

  switch (step.name) {
    case 'recipient':
      return (
        <RecipientStep
          tokens={tokens}
          draft={recipient}
          continuesOnMount={isContinuing}
          onAddress={({ token, place, address, amount: asked }, draft) => {
            setIsContinuing(false)
            // Another asset or a link's own amount starts the amount over; else it is kept.
            if (asked !== undefined || draft.assetId !== recipient.assetId) {
              setAmount({ amount: asked, sendAll: false })
            }
            setRecipient(draft)
            setStep({ name: 'amount', target: targetOf(token, place, address) })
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
