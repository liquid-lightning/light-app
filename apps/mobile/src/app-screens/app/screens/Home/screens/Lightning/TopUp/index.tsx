import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import { useLightningAssets } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { baseUnitsToMsat } from '@/app-screens/app/screens/Home/lightning/msat-units'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { MoveResult } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveResult'
import {
  RegionFailed,
  RegionLoading,
  SkeletonButton,
  SkeletonField,
  SkeletonParagraph,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'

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
  const { scope } = useHome()
  const lightningAssets = useLightningAssets(scope)
  const portfolio = useQuery({
    ...walletQueries.portfolio(scope),
    select: snapshot => snapshot.data?.assets,
  })
  const walletAssets = portfolio.data

  if (!walletAssets || !lightningAssets.native) {
    return (
      <PageFrame>
        {(() => {
          if (portfolio.isError || lightningAssets.providerAssets.isError) {
            return (
              <RegionFailed
                title={t("Couldn't load the wallet")}
                description={t('Something went wrong while reading the wallet. Try again.')}
                onRetry={() => {
                  void portfolio.refetch()
                  void lightningAssets.providerAssets.refetch()
                }}
              />
            )
          }

          // The wallet's balances come with its first sync.
          return (
            <RegionLoading label={t('Loading the wallet')}>
              <SkeletonParagraph lines={2} />
              <SkeletonField />
              <SkeletonField />
              <SkeletonButton />
            </RegionLoading>
          )
        })()}
      </PageFrame>
    )
  }

  // Assets both Lightning moves and the wallet holds; the native asset always.
  const assets = lightningAssets.all.flatMap((asset): TopUpAsset[] => {
    const held = walletAssets.find(candidate => candidate.rawAssetId === asset.rawAssetId)
    const walletMsat = baseUnitsToMsat(held?.amountSats ?? '0')

    if (!asset.isNative && walletMsat === '0' && asset.rawAssetId !== requested) return []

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
      rawAssetId:
        assets.find(({ asset }) => asset.rawAssetId === requestedAssetId)?.asset.rawAssetId ??
        assets[0].asset.rawAssetId,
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
