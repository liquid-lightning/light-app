import { zodResolver } from '@hookform/resolvers/zod'
import type { ConfirmationRequest } from '@repo/wallet-core'
import { Input, Label, ListGroup, TextField } from 'heroui-native'
import { useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'

import { useReadRequestCopy } from '../../hooks/use-read-request-copy'
import { ConfirmationPage } from '../ConfirmationPage'

type Props = { id: string; request: ConfirmationRequest }

/**
 * A request without a page of its own: its title, its message, and, when the
 * core asks for one, a phrase the user types before confirming.
 */
export function DefaultRequest({ id, request }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const readCopy = useReadRequestCopy()(request)
  const { confirmPhrase } = request
  // The dapp core sends no title of its own; wallet methods do.
  const title = readCopy?.title ?? request.title ?? t('Confirmation needed')
  const message = readCopy?.message ?? request.message
  const isLocal = request.requester === undefined

  // The phrase is typed exactly as the core wrote it, never translated.
  const formSchema = useMemo(
    () =>
      z.object({
        typed: z
          .string()
          .refine(value => confirmPhrase === undefined || value.trim() === confirmPhrase),
      }),
    [confirmPhrase],
  )
  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: { typed: '' },
  })

  const onSubmit = handleSubmit(() => respond())

  // Read requests use the app's translated copy; anything else shows the
  // core's own copy as given.
  return (
    <ConfirmationPage
      request={request}
      title={title}
      statement={isLocal ? message : undefined}
      confirmLabel={request.confirmLabel ?? t('Confirm')}
      canConfirm={isValid}
      onConfirm={() => void onSubmit()}
    >
      {!isLocal && message !== undefined && message !== '' && (
        <ListGroup>
          <ListGroup.Item>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle selectable>{message}</ListGroup.ItemTitle>
            </ListGroup.ItemContent>
          </ListGroup.Item>
        </ListGroup>
      )}
      {confirmPhrase !== undefined && (
        <Controller
          control={control}
          name='typed'
          render={({ field: { value, onChange, onBlur } }) => (
            <TextField>
              <Label>{t('Type {{phrase}} to confirm', { phrase: confirmPhrase })}</Label>
              <Input
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                autoCapitalize='none'
                autoComplete='off'
                autoCorrect={false}
                spellCheck={false}
                placeholder={confirmPhrase}
              />
            </TextField>
          )}
        />
      )}
    </ConfirmationPage>
  )
}
