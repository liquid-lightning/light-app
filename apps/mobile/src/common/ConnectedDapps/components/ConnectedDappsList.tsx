import type { AccountGroupId, ConnectedDappView } from '@repo/wallet-core'
import { type Href, Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { dappHost, dappName } from '@/common/DappRequesterIdentity'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import UiButtonPending from '@/ui/UiButton/pending'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { useConnectedDapps } from '../hooks/use-connected-dapps'
import { useDisconnectDapp } from '../hooks/use-disconnect-dapp'

const DISCONNECT_ACTION = 'disconnect'
const SKELETON_ROWS = 3

type ConnectedDappsListProps = {
  accountGroupId: AccountGroupId
  /** Where a row opens its dapp's page. */
  dappHref: (sessionId: string) => Href
  /** Lays out the `ListGroup` rows, or their loading placeholders, in a `ListGroup`. */
  renderRows: (rows: ReactNode) => ReactNode
  /** Lays out the failed and empty states. */
  renderState: (state: ReactNode) => ReactNode
}

/** The dapps connected to one account, each with its disconnect, or why there are none. */
export function ConnectedDappsList({
  accountGroupId,
  dappHref,
  renderRows,
  renderState,
}: ConnectedDappsListProps) {
  const { t } = useTranslation()
  const { dappSessions, dapps } = useConnectedDapps(accountGroupId)

  if (!dapps && dappSessions.isPending) {
    return renderRows(<DappRowsSkeleton />)
  }

  if (!dapps) {
    return renderState(
      <UiEmptyError
        title={t("Couldn't load connected dapps")}
        description={t('Try again in a moment.')}
        onRetry={() => void dappSessions.refetch()}
        isRetrying={dappSessions.isFetching}
      />,
    )
  }

  if (dapps.length === 0) {
    return renderState(
      <UiEmptyNoData
        title={t('No connected dapps')}
        description={t('Dapps you connect to this account show here.')}
      />,
    )
  }

  return renderRows(<DappRows accountGroupId={accountGroupId} dapps={dapps} dappHref={dappHref} />)
}

/** Rows shaped like `DappRows`: avatar, name and counts, and the disconnect. */
function DappRowsSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading connected dapps')} className='gap-0'>
      <UiSkeleton.Rows rows={SKELETON_ROWS} prefix='avatar' hasDescription hasSeparators />
    </UiSkeleton>
  )
}

function DappRows({
  accountGroupId,
  dapps,
  dappHref,
}: {
  accountGroupId: AccountGroupId
  dapps: ConnectedDappView[]
  dappHref: (sessionId: string) => Href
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
        <Link href={dappHref(dapp.sessionId)} asChild>
          <UiListGroupPressableItem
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
                {t('{{methods}} · {{networks}}', {
                  methods: t('{{count}} method', { count: methodCount }),
                  networks: t('{{count}} network', { count: dapp.chains.length }),
                })}
              </ListGroup.ItemDescription>
            </ListGroup.ItemContent>
            <ListGroup.ItemSuffix>
              <UiButtonPending
                variant='danger-soft'
                size='sm'
                accessibilityLabel={t('Disconnect {{host}}', { host })}
                isPending={isDisconnecting}
                pendingLabel={t('Disconnecting…')}
                onPress={() => disconnect(dapp.sessionId)}
              >
                {t('Disconnect')}
              </UiButtonPending>
            </ListGroup.ItemSuffix>
          </UiListGroupPressableItem>
        </Link>
      </Fragment>
    )
  })
}
