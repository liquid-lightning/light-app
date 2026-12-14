import type { AccountGroupId, ConnectedDappView } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button, Spinner } from 'heroui-native'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { useDisconnectDapp } from '@/app-screens/app/components/ConnectedDapps/hooks/use-disconnect-dapp'
import { SettingsMenuItem } from '@/app-screens/app/components/SettingsMenuItem'
import { dappHost, dappName } from '@/common/DappRequesterIdentity'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'

const DISCONNECT_ACTION = 'disconnect'

/** The dapps connected to one account, from every account's sessions. */
export function useConnectedDapps(accountGroupId: AccountGroupId) {
  const dappSessions = useQuery(walletQueries.dappSessions())
  const dapps = dappSessions.data?.filter(dapp => dapp.accountGroupIds.includes(accountGroupId))

  return { dappSessions, dapps }
}

type ConnectedDappsListProps = {
  accountGroupId: AccountGroupId
  /** Lays out the rows. */
  renderRows: (rows: ReactNode) => ReactNode
  /** Lays out the loading, failed and empty states. */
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
    return renderState(<Spinner size='lg' accessibilityLabel={t('Loading connected dapps')} />)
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

  return dapps.map(dapp => {
    const isDisconnecting = disconnectingId === dapp.sessionId
    const name = dappName(dapp.requester, t)
    const host = dappHost(dapp.requester) ?? name
    const methodCount = new Set(
      dapp.chains.flatMap(chain => chain.methods.map(method => method.id)),
    ).size

    return (
      <Link
        key={dapp.sessionId}
        href={{
          pathname: '/settings/account/[accountGroupId]/connected-dapps/[sessionId]',
          params: { accountGroupId, sessionId: dapp.sessionId },
        }}
        asChild
      >
        <SettingsMenuItem
          leadingContent={<UiAvatarInitial size='sm' name={name} />}
          title={name}
          subtitle={`${t('{{count}} method', { count: methodCount })} · ${t('{{count}} network', { count: dapp.chains.length })}`}
          showChevron={false}
          onPress={onOpenDapp}
          // The nested "Disconnect" button is not reachable by a screen reader
          // inside the row, so the row offers the same action.
          accessibilityActions={[
            { name: DISCONNECT_ACTION, label: t('Disconnect {{host}}', { host }) },
          ]}
          onAccessibilityAction={event => {
            if (event.nativeEvent.actionName === DISCONNECT_ACTION) disconnect(dapp.sessionId)
          }}
          trailingContent={
            <Button
              variant='danger-soft'
              size='sm'
              accessibilityLabel={t('Disconnect {{host}}', { host })}
              isDisabled={isDisconnecting}
              onPress={() => disconnect(dapp.sessionId)}
            >
              {isDisconnecting ? t('Disconnecting…') : t('Disconnect')}
            </Button>
          }
        />
      </Link>
    )
  })
}
