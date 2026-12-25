import { zodResolver } from '@hookform/resolvers/zod'
import type { RouteCheck } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { ServerIcon } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { lightningMutations } from '@/api/modules/lightning'
import { AmountEntry } from '@/app-screens/app/components/AmountEntry'
import { AssetLabel } from '@/app-screens/app/components/AssetLabel'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { TargetCard } from '@/app-screens/app/components/TargetCard'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useReadMsatAmount } from '@/app-screens/app/hooks/use-read-msat-amount'
import { useStepBack } from '@/app-screens/app/hooks/use-step-back'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { shortId } from '@/helpers/formatters'

import type { RouteDraft } from '../route-check'
import { RouteParameterList } from './RouteParameterList'

type Props = {
  route: RouteDraft
  /** Routes carry the native asset only. */
  native: LightningDisplayAsset
  /** Back to the destination, with what is set so far. */
  onBack: (route: RouteDraft) => void
  onFound: (result: RouteCheck, route: RouteDraft) => void
}

/** How much the route carries and its limits; the check asks the node for routes without paying. */
export function DetailsStep({ route, native, onBack, onFound }: Props) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { parse, toInputText } = useMsatFormat()
  const readAmount = useReadMsatAmount()
  const errorMessage = useLightningErrorMessage()
  const check = useMutation(lightningMutations.routeCheck(scope))
  const [parameters, setParameters] = useState(route.parameters)

  const formSchema = useMemo(
    () =>
      z.object({ amount: z.string() }).transform((values, ctx) => {
        // Routes carry msat.
        const amount = readAmount(values.amount, native, { allowsMsat: true })

        if (amount.issue !== null) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.issue })

          return z.NEVER
        }

        return amount.msat
      }),
    [readAmount, native],
  )
  const {
    control,
    handleSubmit,
    getValues,
    formState: { isValid },
  } = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { amount: toInputText(route.amount, native) },
  })

  const back = () =>
    onBack({
      destination: route.destination,
      amount: parse(getValues('amount'), native) ?? route.amount,
      parameters,
    })

  useStepBack({ onBack: check.isPending ? null : back })

  const onSubmit = handleSubmit(async amount => {
    const { destination } = route

    try {
      const result = await check.mutateAsync({ ...parameters, amount, destination })

      onFound(result, { amount, destination, parameters })
    } catch {
      // The mutation's error state carries the failure to the alert.
    }
  })

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <Controller
        control={control}
        name='amount'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <AmountEntry
            asset={native}
            allowsMsat
            header={
              <TargetCard
                icon={ServerIcon}
                title={shortId(route.destination, 8)}
                description={t('Destination')}
                isDisabled={check.isPending}
                onChange={back}
              />
            }
            assetSlot={<AssetLabel asset={native} />}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            inputRef={ref}
            // An empty field has nothing wrong in it yet.
            error={value === '' ? undefined : error?.message}
            submitLabel={t('Check route')}
            pendingLabel={t('Checking…')}
            onSubmit={() => void onSubmit()}
            isPending={check.isPending}
            isSubmitDisabled={!isValid}
            autoFocus={false}
            notice={
              check.error && (
                <MutationErrorAlert
                  message={errorMessage.ofError(
                    check.error,
                    t("Couldn't find a route. Check the details and try again."),
                  )}
                />
              )
            }
          >
            <RouteParameterList
              parameters={parameters}
              native={native}
              isDisabled={check.isPending}
              onChange={changed => setParameters(current => ({ ...current, ...changed }))}
            />
          </AmountEntry>
        )}
      />
    </>
  )
}
