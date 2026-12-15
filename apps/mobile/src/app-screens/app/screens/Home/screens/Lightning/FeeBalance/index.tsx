import { zodResolver } from '@hookform/resolvers/zod'
import { isLightningOutcomeUnknown, type Msat, type NodeFeeRate } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Button } from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations } from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { ReviewPage } from '@/app-screens/app/screens/Home/components/ReviewPage'
import { FeeBalanceRow } from '@/app-screens/app/screens/Home/lightning/components/FeeBalanceRow'
import { MsatAmountField } from '@/app-screens/app/screens/Home/lightning/components/MsatAmountField'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { useLightningBalances } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { useReadMsatAmount } from '@/app-screens/app/screens/Home/lightning/hooks/use-read-msat-amount'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { MoveResult } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveResult'
import {
  DEFAULT_NODE_FEE_RATE,
  NodeFeeRatePicker,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/NodeFeeRatePicker'
import {
  RegionFailed,
  RegionLoading,
  SkeletonButton,
  SkeletonField,
  SkeletonList,
  SkeletonParagraph,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import { UiText } from '@/ui/UiText'

// light-app prefills 5 000 sat (`SheetHost.kt:1503`).
const DEFAULT_TOP_UP_MSAT = '5000000'

type Step = { name: 'form' } | { name: 'review'; amount: Msat } | { name: 'result'; txid: string }

/** The asset wallet's fee balance and its top-up from the node's native funds (light-app `TopUpAssetWalletSheet`). */
export default function FeeBalance() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Fee balance')}>
      <FeeBalancePage />
    </LightningScreen>
  )
}

function FeeBalancePage() {
  const { t } = useTranslation()
  const { scope } = useHome()
  const balances = useLightningBalances(scope, true)
  const nativeRow = balances.rows?.find(row => row.asset.isNative)

  if (nativeRow)
    return <FeeBalanceFlow native={nativeRow.asset} available={nativeRow.onNodeConfirmed} />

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
            <SkeletonParagraph lines={3} />
            <SkeletonList rows={1} hasDescription suffixLines={0} />
            <SkeletonField />
            <SkeletonButton />
          </RegionLoading>
        )
      })()}
    </PageFrame>
  )
}

type FlowProps = {
  native: LightningDisplayAsset
  /** The node's native funds on chain. */
  available: string
}

function FeeBalanceFlow({ native, available }: FlowProps) {
  const { t } = useTranslation()
  const { toInputText } = useMsatFormat()
  // The amount as last typed, to come back to from the review.
  const [draft, setDraft] = useState(() => toInputText(DEFAULT_TOP_UP_MSAT, native))
  const [step, setStep] = useState<Step>({ name: 'form' })

  if (step.name === 'review') {
    return (
      <TopUpFeeBalanceReview
        native={native}
        amount={step.amount}
        onBack={() => setStep({ name: 'form' })}
        onSent={txid => setStep({ name: 'result', txid })}
      />
    )
  }

  if (step.name === 'result') {
    return (
      <MoveResult
        title={t('Fee balance topped up')}
        description={t('Usable for fees after 1 confirmation.')}
        txid={step.txid}
        onDone={() => router.back()}
      />
    )
  }

  return (
    <TopUpFeeBalanceForm
      native={native}
      available={available}
      draft={draft}
      onSubmitted={({ draft: submitted, amount }) => {
        setDraft(submitted)
        setStep({ name: 'review', amount })
      }}
    />
  )
}

type FormProps = FlowProps & {
  draft: string
  onSubmitted: (submitted: { draft: string; amount: Msat }) => void
}

function TopUpFeeBalanceForm({ native, available, draft, onSubmitted }: FormProps) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const readAmount = useReadMsatAmount()

  const formSchema = useMemo(
    () =>
      z.object({ amount: z.string() }).transform((values, ctx) => {
        const amount = readAmount(values.amount, native, { available })

        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })

          return z.NEVER
        }

        return { draft: values.amount, amount: amount.msat }
      }),
    [readAmount, native, available],
  )

  const { control, handleSubmit } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { amount: draft },
  })

  return (
    <PageFrame
      footer={<Button onPress={() => void handleSubmit(onSubmitted)()}>{t('Continue')}</Button>}
    >
      <UiText variant='body-medium' className='text-muted'>
        {t(
          "Issued assets live in a separate on-chain wallet of your node, and network fees are always paid in {{symbol}}. This moves {{symbol}} there from your node's on-chain {{symbol}}.",
          { symbol: native.symbol },
        )}
      </UiText>

      <FeeBalanceRow showsTopUp={false} />

      <Controller
        control={control}
        name='amount'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <MsatAmountField
            ref={ref}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            error={error?.message}
            asset={native}
            availableText={t('Available on node: {{amount}}', {
              amount: format(available, native),
            })}
            isDisabled={false}
          />
        )}
      />
    </PageFrame>
  )
}

type ReviewProps = {
  native: LightningDisplayAsset
  amount: Msat
  onBack: () => void
  onSent: (txid: string) => void
}

function TopUpFeeBalanceReview({ native, amount, onBack, onSent }: ReviewProps) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const topUp = useMutation(lightningMutations.topUpFeeBalance(scope))
  const [feeRate, setFeeRate] = useState<NodeFeeRate>(DEFAULT_NODE_FEE_RATE)
  const move = { amount, feeRate }
  const idempotencyKey = useIdempotencyKey(move)
  const outcomeUnknown = isLightningOutcomeUnknown(topUp.error)

  return (
    <ReviewPage
      title={t('Top up {{amount}}', { amount: format(amount, native) })}
      description={t("From your node's on-chain {{symbol}} to its fee balance.", {
        symbol: native.symbol,
      })}
      confirmLabel={t('Top up')}
      pendingLabel={t('Sending…')}
      onConfirm={() =>
        topUp.mutate({ ...move, idempotencyKey }, { onSuccess: ({ txid }) => onSent(txid) })
      }
      isPending={topUp.isPending}
      outcomeUnknown={outcomeUnknown}
      failure={
        topUp.error &&
        errorMessage.ofError(topUp.error, t("Couldn't top up the fee balance. Try again."))
      }
      onBack={onBack}
    >
      <NodeFeeRatePicker
        value={feeRate}
        isDisabled={topUp.isPending || outcomeUnknown}
        onChange={setFeeRate}
      />
    </ReviewPage>
  )
}
