import type { PayableRequest, PortfolioAsset } from '@repo/wallet-core'
import { useQueries } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { createIdempotencyKey } from '@/api/idempotency-key'
import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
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
  | { name: 'lightning-review'; request: PayableRequest; lightningChain: ScopedChain }
  | { name: 'lightning-result'; paid: PaidRequest; lightningChain: ScopedChain }

/**
 * Sends an asset of the account, on any family's selected network: the form,
 * its review, then the receipt.
 */
export default function Send() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const requestedAssetId = useAssetIdParam()
  const { selected } = useWalletSelection()
  const portfolios = useQueries({
    queries: selected.map(({ scope }) => walletQueries.portfolio(scope)),
  })
  // Each network lists its native asset first, once a sync produced data.
  const [firstAsset, ...otherAssets] = portfolios.flatMap(
    portfolio => portfolio.data?.data?.assets ?? [],
  )
  // Until one has data, the first network without any tells how its sync goes.
  const leadPortfolio = portfolios.find(portfolio => !portfolio.data?.data) ?? portfolios[0]

  // Until a sync produced data there is nothing to send, only how the sync goes.
  if (!firstAsset) {
    return (
      <View
        className='bg-background flex-1 justify-center'
        style={{ paddingHorizontal: appPaddings.left }}
      >
        {leadPortfolio && (
          <PortfolioPlaceholder
            portfolio={leadPortfolio}
            emptyText={t(
              'No tokens to send yet. If the balance is still syncing, come back once it shows on the home screen.',
            )}
          />
        )}
      </View>
    )
  }

  return <SendFlow assets={[firstAsset, ...otherAssets]} requestedAssetId={requestedAssetId} />
}

type FlowProps = {
  /** Every synced network's assets, each network's native asset first. */
  assets: readonly [PortfolioAsset, ...PortfolioAsset[]]
  /** Preselected when it is one of `assets`. */
  requestedAssetId: string | undefined
}

function SendFlow({ assets, requestedAssetId }: FlowProps) {
  const [draft, setDraft] = useState<SendDraft>(() => ({
    values: {
      assetId:
        assets.find(asset => asset.assetId === requestedAssetId)?.assetId ?? assets[0].assetId,
      recipient: '',
      amount: '',
    },
    sendAll: false,
  }))
  const [step, setStep] = useState<Step>({ name: 'form' })

  // Every quote is a transfer of its own: a new key, so it is sent at most once.
  const review = ({ draft: submitted, ...inspected }: InspectedTransfer) => {
    setDraft(submitted)
    setStep({
      name: 'review',
      reviewed: { ...inspected, idempotencyKey: createIdempotencyKey() },
    })
  }

  if (step.name === 'review') {
    const { asset, feeAsset, scopedChain } = step.reviewed

    return (
      <SendReview
        reviewed={step.reviewed}
        onBack={() => setStep({ name: 'form' })}
        onSent={({ txid, quote }) =>
          setStep({ name: 'result', sent: { asset, feeAsset, scopedChain, quote, txid } })
        }
      />
    )
  }

  if (step.name === 'result') {
    return <SendResult sent={step.sent} />
  }

  if (step.name === 'lightning-review') {
    return (
      <LightningReview
        request={step.request}
        lightningChain={step.lightningChain}
        onBack={() => setStep({ name: 'form' })}
        onPaid={paid =>
          setStep({ name: 'lightning-result', paid, lightningChain: step.lightningChain })
        }
      />
    )
  }

  if (step.name === 'lightning-result') {
    return <LightningResult paid={step.paid} lightningChain={step.lightningChain} />
  }

  return (
    <SendForm
      assets={assets}
      draft={draft}
      onInspected={review}
      onLightningRequest={({ draft: submitted, request, lightningChain }) => {
        setDraft(submitted)
        setStep({ name: 'lightning-review', request, lightningChain })
      }}
    />
  )
}
