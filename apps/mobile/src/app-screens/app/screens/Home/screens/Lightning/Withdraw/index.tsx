import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import {
  type LightningAssetBalance,
  useLightningBalances,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { MoveResult } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveResult'
import {
  RegionFailed,
  RegionLoading,
  SkeletonButton,
  SkeletonField,
  SkeletonParagraph,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'

import { type WithdrawDraft, WithdrawForm } from './components/WithdrawForm'
import { type ReviewedWithdrawal, WithdrawReview } from './components/WithdrawReview'

type Step =
  | { name: 'form' }
  | { name: 'review'; reviewed: ReviewedWithdrawal }
  | { name: 'result'; txid: string }

/** The node's on-chain funds back to the wallet (plan §7.10): the form, its review, the receipt. */
export default function Withdraw() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Withdraw')}>
      <WithdrawPage />
    </LightningScreen>
  )
}

function WithdrawPage() {
  const { t } = useTranslation()
  const requestedAssetId = useAssetIdParam()
  const { scope } = useHome()
  const balances = useLightningBalances(scope, true)
  const { rows } = balances

  if (!rows) {
    return (
      <PageFrame>
        {(() => {
          if (balances.isError) {
            return (
              <RegionFailed
                title={t("Couldn't load your Lightning balances.")}
                description={t('Something went wrong while reading the node. Try again.')}
                onRetry={() => void balances.refetch()}
              />
            )
          }

          return (
            <RegionLoading label={t('Loading the node wallet')}>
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

  return <WithdrawFlow rows={rows} requestedAssetId={requestedAssetId} />
}

type FlowProps = {
  /** Native first, never empty. */
  rows: LightningAssetBalance[]
  requestedAssetId: string | undefined
}

function WithdrawFlow({ rows, requestedAssetId }: FlowProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<WithdrawDraft>(() => ({
    values: {
      rawAssetId:
        rows.find(row => row.rawAssetId === requestedAssetId)?.rawAssetId ?? rows[0].rawAssetId,
      amount: '',
    },
    sendAll: false,
  }))
  const [step, setStep] = useState<Step>({ name: 'form' })

  if (step.name === 'review') {
    return (
      <WithdrawReview
        reviewed={step.reviewed}
        onBack={() => setStep({ name: 'form' })}
        onSent={txid => setStep({ name: 'result', txid })}
      />
    )
  }

  if (step.name === 'result') {
    return (
      <MoveResult
        title={t('Withdrawal sent')}
        description={t('Sent to your wallet. It shows there once the network confirms it.')}
        txid={step.txid}
        onDone={() => router.back()}
      />
    )
  }

  return (
    <WithdrawForm
      rows={rows}
      draft={draft}
      onInspected={({ draft: submitted, ...reviewed }) => {
        setDraft(submitted)
        setStep({ name: 'review', reviewed })
      }}
    />
  )
}
