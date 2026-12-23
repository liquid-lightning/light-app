import { type ChainId, type DappRequester, isTestChain } from '@repo/wallet-core'
import { Chip } from 'heroui-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  dappHost,
  dappName,
  DappVerification,
  ImpersonationNotice,
} from '@/common/DappRequesterIdentity'
import { TestNetworkChip } from '@/common/TestNetworkChip'
import { useAppPaddings } from '@/theme/utils'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

/** A network the request is about: its id tells a test one, whatever it is called. */
export type ShownNetwork = { id: ChainId; name: string }

type Props = {
  /** The requesting dapp: its name when given, its host, and how far the transport vouched for it. */
  requester?: DappRequester
  networks?: readonly ShownNetwork[]
  title: string
  statement?: ReactNode
  children?: ReactNode
  /** The page's actions, pinned under the scrolling body. */
  footer: ReactNode
}

/**
 * The frame of every dapp request page: who asks and on which network, pinned; a dapp that is not
 * the site it claims to be, before anything it asks; then what, the details, and the actions.
 */
export function ConfirmationLayout({
  requester,
  networks = [],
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
        className='flex-row items-center gap-3 pb-3'
        // Under the status bar where the page fills the screen; a sheet has no inset, only its edge.
        style={{ ...horizontalPadding, paddingTop: Math.max(24, insets.top + 12) }}
      >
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
              <DappVerification requester={requester} hidesInvalid className='mt-1 self-start' />
            </View>
          </>
        )}
        <View className='ml-auto max-w-1/2 items-end gap-1'>
          {networks.map(network => {
            if (isTestChain(network.id)) {
              return <TestNetworkChip key={network.id} label={network.name} />
            }

            return (
              <Chip key={network.id} size='sm' variant='soft' color='default'>
                {network.name}
              </Chip>
            )
          })}
        </View>
      </View>

      <UiPage isKeyboardAware contentInsetAdjustmentBehavior='never' className='gap-4'>
        {requester !== undefined && <ImpersonationNotice requester={requester} />}
        <View className='gap-1'>
          <UiText variant='headline-small' role='heading'>
            {title}
          </UiText>
          {(() => {
            if (typeof statement !== 'string') return statement

            return (
              <UiText variant='body-medium' className='text-muted'>
                {statement}
              </UiText>
            )
          })()}
        </View>
        {children}
      </UiPage>

      <View
        className='gap-3 pt-3'
        style={{ ...horizontalPadding, paddingBottom: insets.bottom + 16 }}
      >
        {footer}
      </View>
    </View>
  )
}
