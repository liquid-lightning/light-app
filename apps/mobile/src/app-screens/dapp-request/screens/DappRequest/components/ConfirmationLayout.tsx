import { hostOf } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import type { ReactNode } from 'react'
import { Platform, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAppPaddings } from '@/theme/utils'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

type Props = {
  /** The requesting dapp's origin; its host heads the page. */
  origin?: string
  network?: string
  title: string
  statement?: ReactNode
  children?: ReactNode
  /** The page's actions, pinned under the scrolling body. */
  footer: ReactNode
}

/** The frame of every dapp request page: who asks, what, the details, and the actions. */
export function ConfirmationLayout({ origin, network, title, statement, children, footer }: Props) {
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()
  const host = origin === undefined ? undefined : (hostOf(origin) ?? origin)
  const horizontalPadding = { paddingLeft: appPaddings.left, paddingRight: appPaddings.right }

  return (
    <View className='bg-background flex-1'>
      <View
        className='border-border gap-3 border-b pt-6 pb-4'
        // Android pushes the modal full screen; the iOS page sheet sits below the status bar.
        style={{
          ...horizontalPadding,
          ...(Platform.OS === 'android' && { paddingTop: insets.top + 24 }),
        }}
      >
        {(host !== undefined || network !== undefined) && (
          <View className='flex-row items-center gap-2'>
            {host !== undefined && (
              <>
                <UiAvatarInitial size='sm' name={host} />
                <UiText variant='body-medium' className='text-muted flex-1' numberOfLines={1}>
                  {host}
                </UiText>
              </>
            )}
            {network !== undefined && (
              <Chip size='sm' variant='soft' className='ml-auto'>
                {network}
              </Chip>
            )}
          </View>
        )}
        <View className='gap-1'>
          <UiText variant='headline-small' role='heading'>
            {title}
          </UiText>
          {typeof statement === 'string' && (
            <UiText variant='body-medium' className='text-muted'>
              {statement}
            </UiText>
          )}
          {statement !== undefined && typeof statement !== 'string' && statement}
        </View>
      </View>

      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps='handled'
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 16, paddingTop: 16, paddingBottom: 16, ...horizontalPadding }}
      >
        {children}
      </KeyboardAwareScrollView>

      <View
        className='border-border gap-3 border-t pt-4'
        style={{ ...horizontalPadding, paddingBottom: insets.bottom + 16 }}
      >
        {footer}
      </View>
    </View>
  )
}
