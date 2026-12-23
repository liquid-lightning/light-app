import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { FieldError, TextField } from 'heroui-native'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { z } from 'zod'

import { lightningQueries } from '@/api/modules/lightning'
import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { PasteOrScan } from '@/app-screens/app/components/PasteOrScan'
import { recipientText, RecipientTextArea } from '@/app-screens/app/components/RecipientTextArea'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

import type { NativeRequest } from './PaymentForm'

const formSchema = z.object({ request: z.string() })

type Props = {
  /** Filled in when the person comes back to change it. */
  text: string
  onRead: (request: NativeRequest) => void
}

/**
 * The request to pay: a BOLT11 invoice or a BOLT12 offer, the ones the parameters apply to. A
 * pasted or scanned one goes on by itself, as in Send.
 */
export function RequestForm({ text, onRead }: Props) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { scope } = useLightningRouteChain()
  const errorMessage = useLightningErrorMessage()
  const {
    control,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { isSubmitting },
  } = useForm({ resolver: zodResolver(formSchema), defaultValues: { request: text } })
  const request = useWatch({ control, name: 'request' })

  const onSubmit = handleSubmit(async values => {
    try {
      const input = await queryClient.query(lightningQueries.paymentInput(scope, values.request))

      if (input.kind === 'bolt11' || input.kind === 'bolt12') {
        onRead(input)

        return
      }

      setError('request', { message: t('Enter a BOLT11 invoice or a BOLT12 offer.') })
    } catch (error) {
      setError('request', {
        message: errorMessage.ofError(error, t("Couldn't read the invoice. Try again.")),
      })
    }
  })

  const take = (taken: string) => {
    setValue('request', recipientText(taken))
    clearErrors('request')
    void onSubmit()
  }

  return (
    <ActionPage
      actions={
        request !== '' && (
          <UiButtonPending
            size='lg'
            isPending={isSubmitting}
            pendingLabel={t('Checking…')}
            onPress={() => void onSubmit()}
          >
            {t('Continue')}
          </UiButtonPending>
        )
      }
    >
      <Stack.Screen options={{ gestureEnabled: true }} />

      <View className='gap-3'>
        <UiText variant='headline-small'>{t('Invoice or offer')}</UiText>
        <Controller
          control={control}
          name='request'
          render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
            <TextField isDisabled={isSubmitting} isInvalid={!!error}>
              <RecipientTextArea
                ref={ref}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder={t('BOLT11 invoice or BOLT12 offer')}
                accessibilityLabel={t('Invoice or offer')}
              />
              <FieldError>{error?.message}</FieldError>
            </TextField>
          )}
        />
        <PasteOrScan isDisabled={isSubmitting} onTake={take} />
      </View>
    </ActionPage>
  )
}
