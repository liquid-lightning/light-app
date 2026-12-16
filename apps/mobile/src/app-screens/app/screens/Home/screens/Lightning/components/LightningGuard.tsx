import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { Spinner } from 'heroui-native'
import { createContext, type PropsWithChildren, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { type ScopedChain, useWalletSelection } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useAppPaddings } from '@/theme/utils'
import UiEmptyError from '@/ui/UiEmpty/error'

const LightningChainContext = createContext<ScopedChain | null>(null)

/** The network the Lightning routes work on, with the selected account on it. */
export function useLightningRouteChain() {
  const lightningChain = useContext(LightningChainContext)

  if (!lightningChain) throw new Error('Lightning routes render inside the Lightning guard')

  return lightningChain
}

/**
 * The guard of every Lightning route: the branch works on the chain its URL
 * names (`chainId`), which must be one of the selected networks; Lightning
 * stays invisible (back to Home) unless the selected account enabled it there.
 * The children (the branch's navigator, with its own headers) render once it
 * is; until then the branch takes Home's header, so the way back stays.
 */
export function LightningGuard({ children }: PropsWithChildren) {
  // The branch's layout has no route of its own to type the param by.
  const { chainId } = useLocalSearchParams<{ chainId?: string | string[] }>()
  const { selected } = useWalletSelection()
  // The id comes from the URL: only a selected network is trusted.
  const lightningChain = selected.find(({ chain }) => chain.id === chainId)

  if (!lightningChain) return <Redirect href='/' />

  return <ChainLightningGuard lightningChain={lightningChain}>{children}</ChainLightningGuard>
}

function ChainLightningGuard({
  lightningChain,
  children,
}: PropsWithChildren<{ lightningChain: ScopedChain }>) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const lightning = useLightning(lightningChain.scope)
  const errorMessage = useLightningErrorMessage()

  if (lightning.isEnabled) {
    return (
      <LightningChainContext value={lightningChain}>
        <Stack.Screen options={{ headerShown: false }} />
        {children}
      </LightningChainContext>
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
              <UiEmptyError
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
