import type { AccountGroupRecord, AccountsState, ConnectedDappView } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { type Href, Redirect, router, Stack } from 'expo-router'
import { SkeletonGroup } from 'heroui-native'
import type { TFunction } from 'i18next'
import { UnplugIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { DangerConfirmSheet } from '@/common/DangerConfirmSheet'
import { DappAvatar } from '@/common/DappAvatar'
import {
  dappHost,
  dappName,
  DappVerification,
  ImpersonationNotice,
} from '@/common/DappRequesterIdentity'
import { NetworkChip } from '@/common/NetworkChip'
import UiButtonGhostDanger from '@/ui/UiButton/ghost-danger'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiListGroupSectionSkeleton from '@/ui/UiListGroup/section-skeleton'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'
import { UiText } from '@/ui/UiText'

import { useDisconnectDapp } from '../../hooks/use-disconnect-dapp'
import { DappAccounts } from './components/DappAccounts'
import { MethodPolicies } from './components/MethodPolicies'

type ConnectedDappDetailsProps = {
  accountGroupId: string
  sessionId: string
  /** The account's dapps, where the page goes once its account or dapp is gone. */
  listHref: Href
}

/**
 * One account's connected dapp: the accounts it sees, which methods it may call without approval,
 * and its disconnect. Settings and the dapps modal each open it from their list.
 */
export function ConnectedDappDetails({
  accountGroupId,
  sessionId,
  listHref,
}: ConnectedDappDetailsProps) {
  const { t } = useTranslation()
  const accounts = useQuery(walletQueries.accounts())
  const dappSessions = useQuery(walletQueries.dappSessions())

  if ((!accounts.data && accounts.isPending) || (!dappSessions.data && dappSessions.isPending)) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading connected dapps')}>
          <View className='items-center gap-2'>
            <SkeletonGroup.Item className='h-3 w-32 rounded-md' />
            <SkeletonGroup.Item className='h-7 w-28 rounded-full' />
          </View>
          <UiSkeleton.List rows={1} />
          <UiListGroupSectionSkeleton rows={3} hasDescription suffixLines={1} />
        </UiSkeleton>
      </UiPage>
    )
  }

  if (!accounts.data || !dappSessions.data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load connected dapps")}
          description={t('Try again in a moment.')}
          onRetry={() => {
            void accounts.refetch()
            void dappSessions.refetch()
          }}
        />
      </UiPage>
    )
  }

  // The ids come from the URL, so they may name no account or dapp, or one just removed.
  const group = accounts.data.accountGroups.find(candidate => candidate.id === accountGroupId)

  if (!group) return <Redirect href={listHref} />

  return (
    <ConnectedDappItemContent
      group={group}
      accounts={accounts.data}
      dapps={dappSessions.data}
      sessionId={sessionId}
      listHref={listHref}
    />
  )
}

type ContentProps = {
  group: AccountGroupRecord
  accounts: AccountsState
  dapps: ConnectedDappView[]
  sessionId: string
  listHref: Href
}

function ConnectedDappItemContent({ group, accounts, dapps, sessionId, listHref }: ContentProps) {
  const { t } = useTranslation()
  const { disconnect, disconnectingId, disconnectedId } = useDisconnectDapp()
  const [isConfirming, setIsConfirming] = useState(false)
  // The dapp is being taken away from this account here: the page goes back once that is done.
  const [isLeaving, setIsLeaving] = useState(false)

  const dapp = dapps.find(
    candidate => candidate.sessionId === sessionId && candidate.accountGroupIds.includes(group.id),
  )

  if (!dapp) {
    // Disconnecting from this page goes back once it settles.
    if (isLeaving || disconnectingId === sessionId || disconnectedId === sessionId) return null

    return <Redirect href={listHref} />
  }

  const { requester } = dapp
  const name = dappName(requester, t)
  const host = dappHost(requester)

  return (
    <>
      <Stack.Screen
        options={{
          title: name,
          headerTitle: () => (
            <UiStackHeaderTitle leading={<DappAvatar requester={requester} size={28} />}>
              {name}
            </UiStackHeaderTitle>
          ),
        }}
      />

      <UiPage>
        <View className='items-center gap-2.5'>
          {host !== undefined && (
            <UiText variant='body-medium' className='text-muted' numberOfLines={1}>
              {host}
            </UiText>
          )}
          <View className='flex-row flex-wrap items-center justify-center gap-2'>
            <DappVerification requester={requester} hidesInvalid className='self-center' />
            {dapp.chains.map(chain => (
              <NetworkChip key={chain.chainId} id={chain.chainId} name={chain.name} />
            ))}
          </View>
        </View>

        <ImpersonationNotice requester={requester} />

        <DappAccounts
          dapp={dapp}
          accounts={accounts}
          onChoose={ids => setIsLeaving(!ids.includes(group.id))}
          onChooseFailed={() => setIsLeaving(false)}
          onChosen={ids => {
            if (!ids.includes(group.id)) router.back()
          }}
        />

        <MethodPolicies dapp={dapp} />

        <UiButtonGhostDanger
          icon={UnplugIcon}
          accessibilityLabel={t('Disconnect {{host}}', { host: host ?? name })}
          onPress={() => setIsConfirming(true)}
        >
          {t('Disconnect')}
        </UiButtonGhostDanger>
      </UiPage>
      <DangerConfirmSheet
        isOpen={isConfirming}
        onOpenChange={setIsConfirming}
        title={t('Disconnect {{host}}?', { host: host ?? name })}
        description={disconnectNotice(dapp, accounts, t)}
        confirmLabel={t('Disconnect')}
        pendingLabel={t('Disconnecting…')}
        isPending={disconnectingId === dapp.sessionId}
        onConfirm={() => disconnect(dapp.sessionId, () => router.back())}
      />
    </>
  )
}

/** What disconnecting does: its accounts by name when they are one or two, by number when more. */
function disconnectNotice(dapp: ConnectedDappView, { accountGroups }: AccountsState, t: TFunction) {
  const names = accountGroups
    .filter(group => dapp.accountGroupIds.includes(group.id))
    .map(group => group.name)
  const [first = '', second = ''] = names

  if (names.length > 2) {
    return t(
      'The dapp will lose access to {{count}} accounts. To use it again, connect it from the dapp.',
      { count: names.length },
    )
  }

  if (names.length === 2) {
    return t(
      'The dapp will lose access to {{first}} and {{second}}. To use it again, connect it from the dapp.',
      { first, second },
    )
  }

  return t('The dapp will lose access to {{account}}. To use it again, connect it from the dapp.', {
    account: first,
  })
}
