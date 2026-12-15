import { Redirect, Stack } from 'expo-router'
import { Spinner } from 'heroui-native'
import type { PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useWalletSelection } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useAppPaddings } from '@/theme/utils'

import { RegionFailed } from './RegionStates'

/**
 * The guard of every Lightning route: Lightning stays invisible (back to Home)
 * unless the selected account enabled it on this network. The children (the
 * branch's navigator, with its own headers) render once it is; until then the
 * branch takes Home's header, so the way back stays.
 */
export function LightningGuard({ children }: PropsWithChildren) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { scope } = useWalletSelection()
  const lightning = useLightning(scope)
  const errorMessage = useLightningErrorMessage()

  if (lightning.isEnabled) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        {children}
      </>
    )
  }

  // Not read yet, or the read failed: neither shown nor hidden yet.
  if (lightning.isPending || lightning.error) {
    return (
      <View
        className='bg-background flex-1 justify-center'
        style={{ paddingHorizontal: appPaddings.left }}
      >
        <Stack.Screen options={{ headerShown: true, title: t('Lightning') }} />
        {(() => {
          if (lightning.error) {
            return (
              <RegionFailed
                title={t("Couldn't load Lightning")}
                description={errorMessage.ofError(lightning.error, t('Try again in a moment.'))}
                onRetry={lightning.retry}
              />
            )
          }

          return <Spinner size='lg' className='self-center' />
        })()}
      </View>
    )
  }

  return <Redirect href='/' />
}
