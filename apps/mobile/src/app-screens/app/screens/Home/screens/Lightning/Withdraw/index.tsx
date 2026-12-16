import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import {
  type LightningAssetBalance,
  useLightningBalances,
} from '@/app-screens/app/screens/Home/hooks/use-lightning-balances'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { MoveResult } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveResult'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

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
  const { scope } = useLightningRouteChain()
  const balances = useLightningBalances(scope, true)
  const { rows } = balances

  if (!rows) {
    return (
      <UiPage isKeyboardAware>
        {(() => {
          if (balances.isError) {
            return (
              <UiEmptyError
                title={t("Couldn't load your Lightning balances.")}
                description={t('Something went wrong while reading the node. Try again.')}
                onRetry={() => void balances.refetch()}
              />
            )
          }

          return (
            <UiSkeleton label={t('Loading the node wallet')}>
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
      assetId: rows.find(row => row.assetId === requestedAssetId)?.assetId ?? rows[0].assetId,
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
