import { zodResolver } from '@hookform/resolvers/zod'
import {
  isLightningError,
  isLightningOutcomeUnknown,
  type NodeFeeRate,
  type OpenChannelInput,
} from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Alert,
  Button,
  Card,
  ControlField,
  Description,
  FieldError,
  Input,
  Label,
  ListGroup,
  SkeletonGroup,
  TextField,
} from 'heroui-native'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { AssetPicker } from '@/app-screens/app/screens/Home/components/AssetPicker'
import { SheetDetailRow } from '@/app-screens/app/screens/Home/components/DetailSheet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { ReviewPage } from '@/app-screens/app/screens/Home/components/ReviewPage'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import { FeeBalanceRow } from '@/app-screens/app/screens/Home/lightning/components/FeeBalanceRow'
import { MsatAmountField } from '@/app-screens/app/screens/Home/lightning/components/MsatAmountField'
import { parseWholeNumber } from '@/app-screens/app/screens/Home/lightning/form-scalars'
import { useFeeBalance } from '@/app-screens/app/screens/Home/lightning/hooks/use-fee-balance'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import {
  type LightningAssetBalance,
  useLightningBalances,
} from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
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
  SkeletonParagraph,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'

/** The channel the form describes, without its fee rate and key (the review picks those). */
type ChannelMove = Pick<OpenChannelInput, 'rawAssetId' | 'amount' | 'announce' | 'minConf'>

type Step =
  | { name: 'form' }
  | { name: 'review'; asset: LightningDisplayAsset; move: ChannelMove }
  | { name: 'result'; txid: string }

const valuesSchema = z.object({
  rawAssetId: z.string(),
  amount: z.string(),
  minConf: z.string(),
  announce: z.boolean(),
})

type ChannelDraft = z.input<typeof valuesSchema>

/**
 * A dual-funded channel with the provider's swap service, in the native asset
 * or an issued one (light-app `OpenChannelSheet`, `SheetHost.kt:1557-1735`).
 */
export default function OpenChannel() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Open channel')}>
      <OpenChannelPage />
    </LightningScreen>
  )
}

function OpenChannelPage() {
  const { t } = useTranslation()
  const requested = useAssetIdParam()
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
              <SkeletonField />
              <Card>
                <Card.Body className='gap-1'>
                  <SkeletonParagraph lines={4} />
                </Card.Body>
              </Card>
              <SkeletonField />
              <SkeletonField />
              <SkeletonButton />
            </RegionLoading>
          )
        })()}
      </PageFrame>
    )
  }

  // What can fund a channel: the native asset, issued assets the node holds,
  // and a preselected one even without funds (the form then says why it can't).
  const fundable = rows.filter(
    row => row.asset.isNative || BigInt(row.onNode) > 0n || row.rawAssetId === requested,
  )

  return (
    <OpenChannelFlow
      rows={fundable}
      initialAssetId={
        fundable.find(row => row.rawAssetId === requested)?.rawAssetId ?? fundable[0].rawAssetId
      }
    />
  )
}

type FlowProps = {
  /** Native first, never empty. */
  rows: LightningAssetBalance[]
  initialAssetId: string
}

function OpenChannelFlow({ rows, initialAssetId }: FlowProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<ChannelDraft>({
    rawAssetId: initialAssetId,
    amount: '',
    minConf: '',
    announce: true,
  })
  const [step, setStep] = useState<Step>({ name: 'form' })

  if (step.name === 'review') {
    return (
      <OpenChannelReview
        asset={step.asset}
        move={step.move}
        onBack={() => setStep({ name: 'form' })}
        onOpened={txid => setStep({ name: 'result', txid })}
      />
    )
  }

  if (step.name === 'result') {
    return (
      <MoveResult
        title={t('Channel funding broadcast')}
        description={t('The channel opens once its funding transaction confirms.')}
        txid={step.txid}
        onDone={() => router.back()}
      />
    )
  }

  return (
    <OpenChannelForm
      rows={rows}
      draft={draft}
      onSubmitted={({ draft: submitted, asset, move }) => {
        setDraft(submitted)
        setStep({ name: 'review', asset, move })
      }}
    />
  )
}

type FormProps = {
  /** Native first, never empty. */
  rows: LightningAssetBalance[]
  draft: ChannelDraft
  onSubmitted: (submitted: {
    draft: ChannelDraft
    asset: LightningDisplayAsset
    move: ChannelMove
  }) => void
}

function OpenChannelForm({ rows, draft, onSubmitted }: FormProps) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const channelFeeBalance = useFeeBalance(scope, 'channel')
  // The only peer a channel opens with, read up front as light-app does: without one, no channel.
  const swapService = useQuery(lightningQueries.swapService(scope))

  const formSchema = useMemo(
    () =>
      valuesSchema.transform((values, ctx) => {
        const row = rows.find(candidate => candidate.rawAssetId === values.rawAssetId) ?? rows[0]
        const amount = readAmount(values.amount, row.asset, { available: row.onNode })
        const minConf = values.minConf.trim()
        const minConfs = minConf === '' ? undefined : parseWholeNumber(minConf)
        const isMinConfValid = minConfs !== null

        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })
        }
        if (!isMinConfValid) {
          ctx.addIssue({
            code: 'custom',
            path: ['minConf'],
            message: t('Enter a whole number of confirmations.'),
          })
        }
        if (amount.issue !== null || !isMinConfValid) return z.NEVER

        return {
          draft: values,
          asset: row.asset,
          move: {
            rawAssetId: row.rawAssetId,
            amount: amount.msat,
            announce: values.announce,
            // An issued-asset channel prices and builds its funding itself.
            ...(row.asset.isNative && minConfs !== undefined && { minConf: minConfs }),
          } satisfies ChannelMove,
        }
      }),
    [rows, readAmount, t],
  )

  const { control, handleSubmit, getValues, trigger } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: draft,
  })

  const rawAssetId = useWatch({ control, name: 'rawAssetId' })
  const row = rows.find(candidate => candidate.rawAssetId === rawAssetId) ?? rows[0]
  const { asset } = row
  const isFeeBalanceShort = !asset.isNative && channelFeeBalance.isShort
  const hasSwapService = swapService.data != null

  return (
    <PageFrame
      footer={
        <Button
          isDisabled={!hasSwapService || isFeeBalanceShort}
          onPress={() => void handleSubmit(onSubmitted)()}
        >
          {t('Continue')}
        </Button>
      }
    >
      <Controller
        control={control}
        name='rawAssetId'
        render={({ field: { value, onChange } }) => (
          <AssetPicker
            assets={rows.map(candidate => candidate.asset)}
            value={value}
            isDisabled={false}
            onChange={next => {
              onChange(next)
              if (getValues('amount') !== '') void trigger('amount')
            }}
          />
        )}
      />

      {(() => {
        if (swapService.isError) {
          return (
            <Alert status='danger'>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{t('Peer: swap service')}</Alert.Title>
                <Alert.Description>
                  {t("Couldn't read the swap service. Try again.")}
                </Alert.Description>
              </Alert.Content>
              <Button size='sm' variant='secondary' onPress={() => void swapService.refetch()}>
                {t('Try again')}
              </Button>
            </Alert>
          )
        }
        if (swapService.data === null) {
          return (
            <Alert status='danger'>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{t('Peer: swap service')}</Alert.Title>
                <Alert.Description>
                  {t("The swap service isn't set up on the server, so a channel can't be opened.")}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )
        }

        return (
          <Card>
            <Card.Body className='gap-1'>
              <Card.Title>{t('Peer: swap service')}</Card.Title>
              {swapService.isPending && (
                <View
                  accessible
                  accessibilityRole='progressbar'
                  accessibilityLabel={t('Loading swap service…')}
                >
                  <SkeletonGroup isLoading className='gap-2 py-1'>
                    <SkeletonGroup.Item className='h-3 rounded-md' />
                    <SkeletonGroup.Item className='h-3 rounded-md' />
                    <SkeletonGroup.Item className='h-3 rounded-md' />
                    <SkeletonGroup.Item className='h-3 w-2/3 rounded-md' />
                  </SkeletonGroup>
                </View>
              )}
              {!swapService.isPending && (
                <Card.Description>
                  {t(
                    'A channel can only be opened with the swap service. It puts in as much as you do, so the channel holds twice your amount and you can receive right away.',
                  )}
                </Card.Description>
              )}
            </Card.Body>
          </Card>
        )
      })()}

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
            asset={asset}
            availableText={t('On node: {{amount}}', { amount: format(row.onNode, asset) })}
            isDisabled={false}
          />
        )}
      />

      {asset.isNative && (
        <Controller
          control={control}
          name='minConf'
          render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
            <TextField isInvalid={!!error}>
              <Label>{t('Minimum confirmations')}</Label>
              <Input
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder='1'
                keyboardType='number-pad'
              />
              <FieldError>{error?.message}</FieldError>
            </TextField>
          )}
        />
      )}

      {!asset.isNative && <FeeBalanceRow purpose='channel' />}

      <Controller
        control={control}
        name='announce'
        render={({ field: { value, onChange } }) => (
          <ControlField isSelected={value} onSelectedChange={onChange}>
            <View className='flex-1'>
              <Label>{t('Announce')}</Label>
              <Description>{t('Public channel, visible in gossip')}</Description>
            </View>
            <ControlField.Indicator />
          </ControlField>
        )}
      />
    </PageFrame>
  )
}

type ReviewProps = {
  asset: LightningDisplayAsset
  move: ChannelMove
  onBack: () => void
  onOpened: (txid: string) => void
}

function OpenChannelReview({ asset, move, onBack, onOpened }: ReviewProps) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()
  const channelFeeBalance = useFeeBalance(scope, 'channel')
  const open = useMutation(lightningMutations.openChannel(scope))
  const [feeRate, setFeeRate] = useState<NodeFeeRate>(DEFAULT_NODE_FEE_RATE)
  const input = { ...move, ...(asset.isNative && { feeRate }) }
  const idempotencyKey = useIdempotencyKey(input)
  const outcomeUnknown = isLightningOutcomeUnknown(open.error)

  const failure = (() => {
    if (!open.error) return null
    if (isLightningError(open.error, 'not-found')) {
      return t("The swap service isn't set up on the server, so a channel can't be opened.")
    }
    if (isLightningError(open.error, 'invalid-state') && channelFeeBalance.shortReason !== null) {
      return channelFeeBalance.shortReason
    }

    return errorMessage.ofError(open.error, t("Couldn't open the channel. Try again."))
  })()

  return (
    <ReviewPage
      title={t('Open a {{amount}} channel', { amount: format(move.amount, asset) })}
      description={t('Funded from your node, with the swap service as the peer.')}
      confirmLabel={t('Connect & fund channel')}
      pendingLabel={t('Opening…')}
      onConfirm={() =>
        open.mutate({ ...input, idempotencyKey }, { onSuccess: ({ txid }) => onOpened(txid) })
      }
      isConfirmDisabled={!asset.isNative && channelFeeBalance.isShort}
      isPending={open.isPending}
      outcomeUnknown={outcomeUnknown}
      failure={failure}
      onBack={onBack}
    >
      <ListGroup>
        <SheetDetailRow label={t('Announce')} value={move.announce ? t('Yes') : t('No')} />
        {move.minConf !== undefined && (
          <SheetDetailRow label={t('Minimum confirmations')} value={String(move.minConf)} />
        )}
      </ListGroup>

      {asset.isNative && (
        <NodeFeeRatePicker
          value={feeRate}
          isDisabled={open.isPending || outcomeUnknown}
          onChange={setFeeRate}
        />
      )}

      {!asset.isNative && <FeeBalanceRow purpose='channel' showsTopUp={false} />}
    </ReviewPage>
  )
}
