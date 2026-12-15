import type { PayableRequest, PortfolioAsset } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { createIdempotencyKey } from '@/api/idempotency-key'
import { walletQueries } from '@/api/modules/wallet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PortfolioPlaceholder } from '@/app-screens/app/screens/Home/components/PortfolioPlaceholder'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import { useAppPaddings } from '@/theme/utils'

import { LightningResult } from './components/LightningResult'
import { LightningReview, type PaidRequest } from './components/LightningReview'
import { type InspectedTransfer, type SendDraft, SendForm } from './components/SendForm'
import { type SentTransfer, SendResult } from './components/SendResult'
import { type ReviewedTransfer, SendReview } from './components/SendReview'

type Step =
  | { name: 'form' }
  | { name: 'review'; reviewed: ReviewedTransfer }
  | { name: 'result'; sent: SentTransfer }
  | { name: 'lightning-review'; request: PayableRequest }
  | { name: 'lightning-result'; paid: PaidRequest }

/** Sends an asset of the portfolio: the form, its review, then the receipt. */
export default function Send() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const requestedAssetId = useAssetIdParam()
  const { scope } = useHome()
  const portfolio = useQuery(walletQueries.portfolio(scope))
  // The core lists the native asset first, once a sync produced data.
  const [nativeAsset, ...otherAssets] = portfolio.data?.data?.assets ?? []

  // Until a sync produced data there is nothing to send, only how the sync goes.
  if (!nativeAsset) {
    return (
      <View
        className='bg-background flex-1 justify-center'
        style={{ paddingHorizontal: appPaddings.left }}
      >
        <PortfolioPlaceholder
          portfolio={portfolio}
          emptyText={t(
            'No tokens to send yet. If the balance is still syncing, come back once it shows on the home screen.',
          )}
        />
      </View>
    )
  }

  return <SendFlow assets={[nativeAsset, ...otherAssets]} requestedAssetId={requestedAssetId} />
}

type FlowProps = {
  /** The core lists the native asset first: the default, and what pays every fee. */
  assets: readonly [PortfolioAsset, ...PortfolioAsset[]]
  /** Preselected when it is one of `assets`. */
  requestedAssetId: string | undefined
}

function SendFlow({ assets, requestedAssetId }: FlowProps) {
  const [draft, setDraft] = useState<SendDraft>(() => ({
    values: {
      rawAssetId:
        assets.find(asset => asset.rawAssetId === requestedAssetId)?.rawAssetId ??
        assets[0].rawAssetId,
      recipient: '',
      amount: '',
    },
    sendAll: false,
  }))
  const [step, setStep] = useState<Step>({ name: 'form' })
  const [nativeAsset] = assets

  // Every quote is a transfer of its own: a new key, so it is sent at most once.
  const review = ({ draft: submitted, ...inspected }: InspectedTransfer) => {
    setDraft(submitted)
    setStep({
      name: 'review',
      reviewed: { ...inspected, idempotencyKey: createIdempotencyKey() },
    })
  }

  if (step.name === 'review') {
    const { asset } = step.reviewed

    return (
      <SendReview
        reviewed={step.reviewed}
        nativeAsset={nativeAsset}
        onBack={() => setStep({ name: 'form' })}
        onSent={({ txid, quote }) => setStep({ name: 'result', sent: { asset, quote, txid } })}
      />
    )
  }

  if (step.name === 'result') {
    return <SendResult sent={step.sent} nativeAsset={nativeAsset} />
  }

  if (step.name === 'lightning-review') {
    return (
      <LightningReview
        request={step.request}
        onBack={() => setStep({ name: 'form' })}
        onPaid={paid => setStep({ name: 'lightning-result', paid })}
      />
    )
  }

  if (step.name === 'lightning-result') {
    return <LightningResult paid={step.paid} />
  }

  return (
    <SendForm
      assets={assets}
      draft={draft}
      onInspected={review}
      onLightningRequest={({ draft: submitted, request }) => {
        setDraft(submitted)
        setStep({ name: 'lightning-review', request })
      }}
    />
  )
}
