import { zodResolver } from '@hookform/resolvers/zod'
import { Stack } from 'expo-router'
import { Button } from 'heroui-native'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { RecipientEntry } from '@/app-screens/app/components/RecipientEntry'
import { recipientText } from '@/app-screens/app/components/RecipientTextArea'

type Props = {
  /** As entered, when the person comes back to change it. */
  destination: string
  onSubmit: (destination: string) => void
}

/** The node the route leads to. A pasted or scanned ID goes on by itself, as in Send. */
export function DestinationStep({ destination, onSubmit }: Props) {
  const { t } = useTranslation()
  const formSchema = z.object({
    destination: z.string().min(1, t('Enter the destination node ID.')),
  })
  const { control, handleSubmit, setValue } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { destination },
  })
  const entered = useWatch({ control, name: 'destination' })
  const submit = handleSubmit(values => onSubmit(values.destination))

  return (
    <ActionPage
      actions={
        entered !== '' && (
          <Button size='lg' onPress={() => void submit()}>
            {t('Continue')}
          </Button>
        )
      }
    >
      <Stack.Screen options={{ gestureEnabled: true }} />

      <Controller
        control={control}
        name='destination'
        render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
          <RecipientEntry
            ref={ref}
            title={t('Destination')}
            placeholder={t('Node ID')}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            onTake={taken => {
              setValue('destination', recipientText(taken))
              void submit()
            }}
            error={error?.message}
            isDisabled={false}
          />
        )}
      />
    </ActionPage>
  )
}
