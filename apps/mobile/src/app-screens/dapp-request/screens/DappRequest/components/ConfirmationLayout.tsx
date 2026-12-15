import type { DappRequester } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { dappHost, dappName, DappVerification } from '@/common/DappRequesterIdentity'
import { useAppPaddings } from '@/theme/utils'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

type Props = {
  /** The requesting dapp: its name when given, its host, and how far the transport vouched for it. */
  requester?: DappRequester
  /** The page warns of an `INVALID` requester itself, prominently; the header then leaves it out. */
  warnsOfMismatch?: boolean
  network?: string
  title: string
  statement?: ReactNode
  children?: ReactNode
  /** The page's actions, pinned under the scrolling body. */
  footer: ReactNode
}

/** The frame of every dapp request page: who asks, what, the details, and the actions. */
export function ConfirmationLayout({
  requester,
  warnsOfMismatch = false,
  network,
  title,
  statement,
  children,
  footer,
}: Props) {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const appPaddings = useAppPaddings()
  const name = requester === undefined ? undefined : dappName(requester, t)
  const host = requester === undefined ? undefined : dappHost(requester)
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
        {(requester !== undefined || network !== undefined) && (
          <View className='flex-row items-center gap-2'>
            {requester !== undefined && name !== undefined && (
              <>
                <UiAvatarInitial size='sm' name={name} />
                <View className='flex-1'>
                  <UiText variant='body-medium' numberOfLines={1}>
                    {name}
                  </UiText>
                  {host !== undefined && host !== name && (
                    <UiText variant='body-small' className='text-muted' numberOfLines={1}>
                      {host}
                    </UiText>
                  )}
                  <DappVerification
                    requester={requester}
                    hidesInvalid={warnsOfMismatch}
                    className='mt-1 self-start'
                  />
                </View>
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
