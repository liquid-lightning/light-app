import type { AccountGroupId, ConnectedDappView } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button, ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { useDisconnectDapp } from '@/app-screens/app/components/ConnectedDapps/hooks/use-disconnect-dapp'
import { dappHost, dappName } from '@/common/DappRequesterIdentity'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

const DISCONNECT_ACTION = 'disconnect'
const SKELETON_ROWS = 3

/** The dapps connected to one account, from every account's sessions. */
export function useConnectedDapps(accountGroupId: AccountGroupId) {
  const dappSessions = useQuery(walletQueries.dappSessions())
  const dapps = dappSessions.data?.filter(dapp => dapp.accountGroupIds.includes(accountGroupId))

  return { dappSessions, dapps }
}

type ConnectedDappsListProps = {
  accountGroupId: AccountGroupId
  /** Lays out the `ListGroup` rows, or their loading placeholders, in a `ListGroup`. */
  renderRows: (rows: ReactNode) => ReactNode
  /** Lays out the failed and empty states. */
  renderState: (state: ReactNode) => ReactNode
  /** Runs when a row opens the dapp's page. */
  onOpenDapp?: () => void
}

/** The dapps connected to one account, each with its disconnect, or why there are none. */
export function ConnectedDappsList({
  accountGroupId,
  renderRows,
  renderState,
  onOpenDapp,
}: ConnectedDappsListProps) {
  const { t } = useTranslation()
  const { dappSessions, dapps } = useConnectedDapps(accountGroupId)

  if (!dapps && dappSessions.isPending) {
    return renderRows(<DappRowsSkeleton />)
  }

  if (!dapps) {
    return renderState(
      <UiEmpty>
        <UiEmptyHeader>
          <UiEmptyTitle>{t('Couldn’t load connected dapps')}</UiEmptyTitle>
          <UiEmptyDescription>{t('Try again in a moment.')}</UiEmptyDescription>
        </UiEmptyHeader>
        <Button onPress={() => void dappSessions.refetch()}>{t('Try again')}</Button>
      </UiEmpty>,
    )
  }

  if (dapps.length === 0) {
    return renderState(
      <UiEmpty>
        <UiEmptyHeader>
          <UiEmptyTitle>{t('No connected dapps')}</UiEmptyTitle>
          <UiEmptyDescription>
            {t('Dapps you connect to this account show here.')}
          </UiEmptyDescription>
        </UiEmptyHeader>
      </UiEmpty>,
    )
  }

  return renderRows(
    <DappRows accountGroupId={accountGroupId} dapps={dapps} onOpenDapp={onOpenDapp} />,
  )
}

/** Rows shaped like `DappRows`: avatar, name and counts, and the disconnect. */
function DappRowsSkeleton() {
  const { t } = useTranslation()

  return (
    <SkeletonGroup accessibilityLabel={t('Loading connected dapps')}>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Fragment key={index}>
          {index > 0 && <Separator />}
          <View className='flex-row items-center gap-3 p-4'>
            <SkeletonGroup.Item className='size-10 rounded-full' />
            <View className='flex-1 gap-1.5'>
              <SkeletonGroup.Item className='h-4 w-1/2 rounded-md' />
              <SkeletonGroup.Item className='h-3 w-2/3 rounded-md' />
            </View>
            <SkeletonGroup.Item className='h-8 w-24 rounded-full' />
          </View>
        </Fragment>
      ))}
    </SkeletonGroup>
  )
}

function DappRows({
  accountGroupId,
  dapps,
  onOpenDapp,
}: {
  accountGroupId: AccountGroupId
  dapps: ConnectedDappView[]
  onOpenDapp?: () => void
}) {
  const { t } = useTranslation()
  const { disconnect, disconnectingId } = useDisconnectDapp(accountGroupId)

  return dapps.map((dapp, index) => {
    const isDisconnecting = disconnectingId === dapp.sessionId
    const name = dappName(dapp.requester, t)
    const host = dappHost(dapp.requester) ?? name
    const methodCount = new Set(
      dapp.chains.flatMap(chain => chain.methods.map(method => method.id)),
    ).size

    return (
      <Fragment key={dapp.sessionId}>
        {index > 0 && <Separator />}
        <Link
          href={{
            pathname: '/settings/account/[accountGroupId]/connected-dapps/[sessionId]',
            params: { accountGroupId, sessionId: dapp.sessionId },
          }}
          asChild
        >
          <ListGroup.Item
            onPress={onOpenDapp}
            // The nested "Disconnect" button is not reachable by a screen reader
            // inside the row, so the row offers the same action.
            accessibilityActions={[
              { name: DISCONNECT_ACTION, label: t('Disconnect {{host}}', { host }) },
            ]}
            onAccessibilityAction={event => {
              if (event.nativeEvent.actionName === DISCONNECT_ACTION) disconnect(dapp.sessionId)
            }}
          >
            <ListGroup.ItemPrefix>
              <UiAvatarInitial size='sm' name={name} />
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle numberOfLines={1}>{name}</ListGroup.ItemTitle>
              <ListGroup.ItemDescription numberOfLines={1}>
                {`${t('{{count}} method', { count: methodCount })} · ${t('{{count}} network', { count: dapp.chains.length })}`}
              </ListGroup.ItemDescription>
            </ListGroup.ItemContent>
            <ListGroup.ItemSuffix>
              <Button
                variant='danger-soft'
                size='sm'
                accessibilityLabel={t('Disconnect {{host}}', { host })}
                isDisabled={isDisconnecting}
                onPress={() => disconnect(dapp.sessionId)}
              >
                {isDisconnecting ? t('Disconnecting…') : t('Disconnect')}
              </Button>
            </ListGroup.ItemSuffix>
          </ListGroup.Item>
        </Link>
      </Fragment>
    )
  })
}
