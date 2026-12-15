import { Button, Spinner } from 'heroui-native'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useWalletSelectionStatus } from '@/api/modules/wallet'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

/**
 * Renders a branch (the tabs, the dapps modal) once the selected account and
 * network are there, so its screens read them with `useWalletSelection`; until
 * then their loading, or their failure with a retry.
 */
export default function WalletSelectionGuard({ children }: PropsWithChildren) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { selection, isPending, retry } = useWalletSelectionStatus()

  if (selection) return children

  if (isPending) {
    return (
      <View className='bg-background flex-1 items-center justify-center'>
        <Spinner size='lg' accessibilityLabel={t('Loading the wallet')} />
      </View>
    )
  }

  return (
    <View
      className='bg-background flex-1'
      style={{ paddingTop: appPaddings.top, paddingHorizontal: appPaddings.left }}
    >
      <UiEmpty>
        <UiEmptyHeader>
          <UiEmptyTitle>{t("Couldn't load the wallet")}</UiEmptyTitle>
          <UiEmptyDescription>
            {t('Something went wrong while reading the wallet. Try again.')}
          </UiEmptyDescription>
        </UiEmptyHeader>
        <Button onPress={retry}>{t('Try again')}</Button>
      </UiEmpty>
    </View>
  )
}
