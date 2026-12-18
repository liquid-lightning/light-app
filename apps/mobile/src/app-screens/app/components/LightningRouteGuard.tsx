import { type Href, Redirect, Stack } from 'expo-router'
import { Spinner } from 'heroui-native'
import { createContext, type PropsWithChildren, type ReactNode, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useAppPaddings } from '@/theme/utils'
import UiEmptyError from '@/ui/UiEmpty/error'

const LightningChainContext = createContext<ScopedChain | null>(null)

/** The network the Lightning routes work on, with the account they work for. */
export function useLightningRouteChain() {
  const lightningChain = useContext(LightningChainContext)

  if (!lightningChain) throw new Error('Lightning routes render inside a Lightning route guard')

  return lightningChain
}

type Props = PropsWithChildren<{
  /** The network and account the branch's URL names, already trusted. */
  lightningChain: ScopedChain
  /** Where the branch goes when Lightning is off or not offered there. */
  exitHref: Href
}>

/**
 * The gate every Lightning route branch shares once its URL is resolved:
 * Lightning stays invisible (back to `exitHref`) unless the account enabled it
 * on the network. The children (the branch's navigator, with its own headers)
 * render once it is; until then the branch takes its parent's header, so the
 * way back stays.
 */
export function LightningRouteGuard({ lightningChain, exitHref, children }: Props) {
  const { t } = useTranslation()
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
  if (lightning.error) {
    return (
      <LightningRouteFallback>
        <UiEmptyError
          title={t("Couldn't load Lightning")}
          description={errorMessage.ofError(lightning.error, t('Try again in a moment.'))}
          onRetry={lightning.retry}
        />
      </LightningRouteFallback>
    )
  }

  if (lightning.isPending) return <LightningRouteFallback />

  return <Redirect href={exitHref} />
}

/** The branch while its guard reads: the parent's header, and a spinner or what failed. */
export function LightningRouteFallback({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()

  return (
    <View
      className='bg-background flex-1 justify-center'
      style={{ paddingHorizontal: appPaddings.left }}
    >
      <Stack.Screen options={{ headerShown: true, title: t('Lightning') }} />
      {children ?? <Spinner size='lg' className='self-center' />}
    </View>
  )
}
