import { zodResolver } from '@hookform/resolvers/zod'
import type { AssetId, Msat, OpenChannelPlan } from '@repo/wallet-core'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useMutation, useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment, useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { useIdempotencyKey } from '@/api/idempotency-key'
import { lightningMutations, lightningQueries } from '@/api/modules/lightning'
import { AmountEntry } from '@/app-screens/app/components/AmountEntry'
import { AssetLabel } from '@/app-screens/app/components/AssetLabel'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useAssetIdParam } from '@/app-screens/app/hooks/use-asset-id-param'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import { AssetSelect } from '@/app-screens/app/screens/Home/components/AssetSelect'
import { MoveLoader } from '@/app-screens/app/screens/Home/screens/Lightning/components/MoveLoader'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

// Long enough that typing an amount reads one plan, not one per digit.
const PLAN_DEBOUNCE_MS = 300
// Before an amount is typed, the smallest one still tells what is free on the node.
const SMALLEST_MSAT = '1000'
const WHOLE_MSAT = /^\d{1,18}000$/u

/**
 * Opens a channel in one screen: how much goes into it, where that comes from (the node's free
 * money first, the rest from the wallet), what it costs and what it gives. `assetId` and
 * `amount` (msat) prefill it.
 */
export default function OpenChannel() {
  const { t } = useTranslation()
  const requested = useAssetIdParam()

  return (
    <LightningScreen title={t('Open a channel')}>
      <MoveLoader>
        {({ assets, inWallet, native }) => (
          <OpenChannelForm
            // What the account holds can go into a channel, and what it came here for.
            assets={assets.filter(
              ({ assetId }) =>
                assetId === native.assetId || assetId === requested || inWallet[assetId],
            )}
            native={native}
            inWallet={inWallet}
            requested={requested}
          />
        )}
      </MoveLoader>
    </LightningScreen>
  )
}

type FormProps = {
  /** Native first, never empty. */
  assets: LightningDisplayAsset[]
  native: LightningDisplayAsset
  inWallet: Record<AssetId, Msat | undefined>
  requested: AssetId | undefined
}

/** What the plan takes from the wallet of an asset, its fees included. */
function fromWalletOf({ fee, steps }: OpenChannelPlan, assetId: AssetId, isNative: boolean) {
  const sent = steps
    .filter(step => step.assetId === assetId && step.kind === 'top-up')
    .reduce((sum, { amount }) => sum + BigInt(amount ?? 0), 0n)
  const isPaying = steps.some(({ kind }) => kind === 'top-up')

  return isNative && isPaying ? sent + BigInt(fee ?? 0) : sent
}

function OpenChannelForm({ assets, native, inWallet, requested }: FormProps) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const { format, toInputText } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const { amount: prefill } = useLocalSearchParams<{ amount?: string }>()
  const open = useMutation(lightningMutations.openChannel(scope))

  const formSchema = useMemo(
    () =>
      z.object({ amount: z.string(), assetId: z.string() }).transform((values, ctx) => {
        const chosen = assets.find(({ assetId }) => assetId === values.assetId) ?? native
        const amount = readAmount(values.amount, chosen)

        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })

          return z.NEVER
        }

        return { amount: amount.msat, assetId: chosen.assetId }
      }),
    [assets, native, readAmount],
  )

  const first = assets.find(({ assetId }) => assetId === requested) ?? native
  const {
    control,
    handleSubmit,
    setValue,
    formState: { isValid },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: {
      amount:
        typeof prefill === 'string' && WHOLE_MSAT.test(prefill) ? toInputText(prefill, first) : '',
      assetId: first.assetId,
    },
  })
  const [typed, assetId] = useWatch({ control, name: ['amount', 'assetId'] })
  const asset = assets.find(candidate => candidate.assetId === assetId) ?? native
  const amount = readAmount(typed, asset).msat
  const input = { amount: amount ?? SMALLEST_MSAT, assetId: asset.assetId }
  const operationId = useIdempotencyKey(input)
  const [planned] = useDebouncedValue(input, { wait: PLAN_DEBOUNCE_MS })
  const query = useQuery(lightningQueries.openPlan(scope, planned))
  // The last plan stays while the next is read, unless it was another asset's.
  const plan = query.data?.assetId === asset.assetId ? query.data : undefined
  const isCurrent = plan !== undefined && plan.amount === input.amount

  const shortOf = plan
    ? [asset, native].find(
        ({ assetId: id, isNative }) =>
          fromWalletOf(plan, id, isNative) > BigInt(inWallet[id] ?? '0'),
      )
    : undefined
  const shortage =
    amount !== null && isCurrent && shortOf
      ? t('Your wallet has {{amount}}: not enough for this.', {
          amount: format(inWallet[shortOf.assetId] ?? '0', shortOf),
        })
      : undefined

  const onSubmit = handleSubmit(move =>
    open.mutate(
      { ...move, operationId },
      {
        // The channel's page tells the steps from here on.
        onSuccess: operation =>
          router.replace({
            pathname: '/lightning/[chainId]/channel/[channelId]',
            params: { chainId: scope.chainId, channelId: operation.id },
          }),
      },
    ),
  )

  return (
    <Controller
      control={control}
      name='amount'
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <AmountEntry
          asset={asset}
          assetSlot={
            <AssetSelect
              assets={assets.map(option => ({
                assetId: option.assetId,
                symbol: option.symbol,
                name: option.name,
                networks: [{ id: chain.id, name: chain.name, assetId: option.assetId }],
                amount: format(inWallet[option.assetId] ?? '0', option, { bare: true }),
                // Every one of them can go into a channel: nothing to tell apart.
                hasLightning: false,
              }))}
              value={asset.assetId}
              onChange={next => {
                setValue('assetId', next)
                // It read in the last asset's unit.
                setValue('amount', '', { shouldValidate: true })
              }}
            >
              {openList => (
                <AssetLabel asset={asset} onPress={openList} isDisabled={open.isPending} />
              )}
            </AssetSelect>
          }
          availableSlot={
            plan && (
              <UiText variant='body-small' className='text-muted' numberOfLines={1}>
                {t('Free on your node')}{' '}
                <UiText variant='body-small' className='text-foreground font-medium'>
                  {format(plan.free, asset, { bare: true })}
                </UiText>
              </UiText>
            )
          }
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          inputRef={ref}
          // An empty field has nothing wrong in it yet.
          error={value === '' ? undefined : (error?.message ?? shortage)}
          submitLabel={t('Open the channel')}
          pendingLabel={t('Opening…')}
          onSubmit={() => void onSubmit()}
          isPending={open.isPending}
          isSubmitDisabled={!isValid || !isCurrent || shortage !== undefined}
        >
          {(() => {
            if (amount === null) return null

            if (!plan && query.isError) {
              return (
                <MutationErrorAlert
                  message={errorMessage.ofError(
                    query.error,
                    t("Couldn't read what your node has. Try again in a moment."),
                  )}
                />
              )
            }

            if (!plan || planned.amount === SMALLEST_MSAT) {
              return (
                <UiSkeleton label={t('Loading')}>
                  <UiSkeleton.List rows={1} hasDescription />
                </UiSkeleton>
              )
            }

            return <Sources plan={plan} asset={asset} native={native} />
          })()}
          {open.error && (
            <MutationErrorAlert
              message={errorMessage.ofError(
                open.error,
                t("Couldn't open the channel. Nothing was sent. Try again."),
              )}
            />
          )}
        </AmountEntry>
      )}
    />
  )
}

/** Where the channel's money comes from, what the opening costs, and what the channel gives. */
function Sources({
  plan,
  asset,
  native,
}: {
  plan: OpenChannelPlan
  asset: LightningDisplayAsset
  native: LightningDisplayAsset
}) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  // What the opening takes and gives is read before it is confirmed, so it does not hide.
  const bare = (msat: Msat) => format(msat, asset, { bare: true, hideable: false })

  const rows = [
    ...(plan.fromNode !== '0'
      ? [
          {
            key: 'node',
            title: t('From your node'),
            description: t('Available on your node'),
            value: bare(plan.fromNode),
          },
        ]
      : []),
    ...(plan.fromWallet !== '0'
      ? [
          {
            key: 'wallet',
            title: t('From your wallet first'),
            description: t('Sent to your node before the channel opens'),
            value: bare(plan.fromWallet),
          },
        ]
      : []),
    ...(plan.reserve !== '0'
      ? [
          {
            key: 'reserve',
            title: t('Includes a reserve'),
            description: t('Stays on your node while a channel is open'),
            value: bare(plan.reserve),
          },
        ]
      : []),
    ...(plan.nativeTopUp
      ? [
          {
            key: 'fees',
            title: t('{{symbol}} for network fees', { symbol: native.symbol }),
            description: t('From your wallet to your node'),
            value: format(plan.nativeTopUp, native, { hideable: false }),
          },
        ]
      : []),
  ]
  const steps = t('{{count}} step', { count: plan.steps.length })

  return (
    <View className='gap-3'>
      <ListGroup>
        {rows.map((row, index) => (
          <Fragment key={row.key}>
            {index > 0 && <Separator />}
            <ListGroup.Item>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{row.title}</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>{row.description}</ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix>
                <UiText variant='title-small' className='tabular-nums'>
                  {row.value}
                </UiText>
              </ListGroup.ItemSuffix>
            </ListGroup.Item>
          </Fragment>
        ))}
      </ListGroup>
      <View className='gap-0.5 px-1'>
        <UiText variant='body-small' className='text-muted'>
          {plan.fee === null
            ? steps
            : t('{{steps}} · network fees about {{fee}}', {
                fee: format(plan.fee, native, { bare: asset.isNative, hideable: false }),
                steps,
              })}
        </UiText>
        <UiText variant='body-small' className='text-muted'>
          {t('Send up to {{send}} · receive up to {{receive}}', {
            receive: bare(plan.canReceive),
            send: bare(plan.canSend),
          })}
        </UiText>
        {!asset.isNative && (
          <UiText variant='body-small' className='text-muted'>
            {t("This channel is private: other nodes don't see it.")}
          </UiText>
        )}
      </View>
    </View>
  )
}
