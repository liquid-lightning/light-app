import { Link } from 'expo-router'
import { Alert, Button } from 'heroui-native'
import type { ReactNode } from 'react'
import type { GlobalError } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import UiButtonPending from '@/ui/UiButton/pending'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

import { CHAIN_EXISTS_ERROR, type NetworkFormActions } from './use-network-form-actions'

type Props = {
  actions: NetworkFormActions
  /** The form's root error: a failure no field holds. */
  rootError: GlobalError | undefined
  onSubmit: () => void
  /** The family's fields. */
  children: ReactNode
}

/**
 * The page every family's network form fills with its fields: the family it adds a network of,
 * the root error (with the way to the network that already exists), removal and save.
 */
export function NetworkFormShell({ actions, rootError, onSubmit, children }: Props) {
  const { t } = useTranslation()
  const existingChainId =
    rootError?.type === CHAIN_EXISTS_ERROR ? actions.existingChainId : undefined

  return (
    <UiPage
      isKeyboardAware
      footer={
        <>
          {actions.isRemovable && (
            <UiButtonPending
              variant='danger'
              isPending={actions.isRemoving}
              isDisabled={actions.isBusy}
              onPress={() => void actions.remove()}
            >
              {actions.removeLabel}
            </UiButtonPending>
          )}
          <UiButtonPending
            isPending={actions.isSaving}
            isDisabled={actions.isBusy}
            onPress={onSubmit}
          >
            {actions.submitLabel}
          </UiButtonPending>
        </>
      }
    >
      {!actions.isEditing && (
        <UiText variant='body-medium' className='text-muted'>
          {t('Protocol: {{name}}', { name: actions.familyName })}
        </UiText>
      )}

      {children}

      {rootError?.message !== undefined && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{rootError.message}</Alert.Title>
            {existingChainId !== undefined && (
              <Link
                href={{
                  pathname: '/settings/networks/[chainId]',
                  params: { chainId: existingChainId },
                }}
                replace
                asChild
              >
                <Button size='sm' variant='secondary' className='mt-2 self-start'>
                  {t('Edit network')}
                </Button>
              </Link>
            )}
          </Alert.Content>
        </Alert>
      )}
    </UiPage>
  )
}
