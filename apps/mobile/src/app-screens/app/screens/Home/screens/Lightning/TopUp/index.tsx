import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { baseUnitsToMsat } from '@/app-screens/app/screens/Home/msat-units'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { MoveResult } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveResult'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { type TopUpAsset, type TopUpDraft, TopUpForm } from './components/TopUpForm'
import { type ReviewedTopUp, TopUpReview } from './components/TopUpReview'

type Step =
  | { name: 'form' }
  | { name: 'review'; reviewed: ReviewedTopUp }
  | { name: 'result'; txid: string }

/** Wallet funds to the node (plan §7.8): the form, its review at the wallet's fee speeds, the receipt. */
export default function TopUp() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Top up')}>
      <TopUpPage />
    </LightningScreen>
  )
}

function TopUpPage() {
  const { t } = useTranslation()
  const requested = useAssetIdParam()
  const { scope } = useLightningRouteChain()
  const lightningAssets = useLightningAssets(scope)
  // The network's holdings once the wallet itself has read it: what it can move.
  const holdings = useQuery({
    ...walletQueries.holdings(useWalletSelection()),
    select: ({ assets, chains }) => {
      const chain = chains.find(candidate => candidate.chainId === scope.chainId)

      if (chain?.sources.onchain?.state !== 'ready') return undefined

      return assets?.filter(holding => holding.chainId === scope.chainId)
    },
  })
  const chainHoldings = holdings.data

  if (!chainHoldings || !lightningAssets.native) {
    return (
      <UiPage isKeyboardAware>
        {(() => {
          if (holdings.isError || lightningAssets.providerAssets.isError) {
            return (
              <UiEmptyError
                title={t("Couldn't load the wallet")}
                description={t('Something went wrong while reading the wallet. Try again.')}
                onRetry={() => {
                  void holdings.refetch()
                  void lightningAssets.providerAssets.refetch()
                }}
              />
            )
          }

          // The wallet's balances come with the holdings' first read.
          return (
            <UiSkeleton label={t('Loading the wallet')}>
              <UiSkeleton.Paragraph lines={2} />
              <UiSkeleton.Field />
              <UiSkeleton.Field />
              <UiSkeleton.Button />
            </UiSkeleton>
          )
        })()}
      </UiPage>
    )
  }

  // Assets both Lightning moves and the wallet itself holds; the native asset always.
  const assets = lightningAssets.all.flatMap((asset): TopUpAsset[] => {
    const holding = chainHoldings.find(candidate => candidate.assetId === asset.assetId)
    const onchain = holding && positionOf(holding, 'onchain')
    const walletMsat = baseUnitsToMsat(onchain?.amount ?? '0')

    if (!asset.isNative && walletMsat === '0' && asset.assetId !== requested) return []

    return [{ asset, walletMsat }]
  })

  return <TopUpFlow assets={assets} requestedAssetId={requested} />
}

type FlowProps = {
  /** Native first, never empty. */
  assets: TopUpAsset[]
  requestedAssetId: string | undefined
}

function TopUpFlow({ assets, requestedAssetId }: FlowProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<TopUpDraft>(() => ({
    values: {
      assetId:
        assets.find(({ asset }) => asset.assetId === requestedAssetId)?.asset.assetId ??
        assets[0].asset.assetId,
      amount: '',
    },
    sendAll: false,
  }))
  const [step, setStep] = useState<Step>({ name: 'form' })

  if (step.name === 'review') {
    return (
      <TopUpReview
        reviewed={step.reviewed}
        onBack={() => setStep({ name: 'form' })}
        onSent={txid => setStep({ name: 'result', txid })}
      />
    )
  }

  if (step.name === 'result') {
    return (
      <MoveResult
        title={t('Top-up sent')}
        description={t('Sent to your node. It counts there once the network confirms it.')}
        txid={step.txid}
        onDone={() => router.back()}
      />
    )
  }

  return (
    <TopUpForm
      assets={assets}
      draft={draft}
      onInspected={({ draft: submitted, ...reviewed }) => {
        setDraft(submitted)
        setStep({ name: 'review', reviewed })
      }}
    />
  )
}
