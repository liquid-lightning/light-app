import type { AccountGroupId, ConnectedDappView } from '@repo/wallet-core'
import { type Href, Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { dappName } from '@/common/DappRequesterIdentity'
import UiAvatarInitialShared from '@/ui/UiAvatar/initial-shared'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { dappTransitionTag } from '../dapp-transition-tag'
import { useConnectedDapps } from '../hooks/use-connected-dapps'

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

/** The dapps connected to one account, each opening its page, or why there are none. */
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

  return renderRows(<DappRows dapps={dapps} dappHref={dappHref} />)
}

/** Rows shaped like `DappRows`: avatar, name and counts. */
function DappRowsSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading connected dapps')} className='gap-0'>
      <UiSkeleton.Rows rows={SKELETON_ROWS} prefix='avatar' hasDescription hasSeparators />
    </UiSkeleton>
  )
}

function DappRows({
  dapps,
  dappHref,
}: {
  dapps: ConnectedDappView[]
  dappHref: (sessionId: string) => Href
}) {
  const { t } = useTranslation()

  return dapps.map((dapp, index) => {
    const name = dappName(dapp.requester, t)
    const methodCount = new Set(
      dapp.chains.flatMap(chain => chain.methods.map(method => method.id)),
    ).size

    return (
      <Fragment key={dapp.sessionId}>
        {index > 0 && <Separator />}
        <Link href={dappHref(dapp.sessionId)} asChild>
          <UiListGroupPressableItem>
            <ListGroup.ItemPrefix>
              <UiAvatarInitialShared
                size='sm'
                name={name}
                transitionTag={dappTransitionTag(dapp.sessionId)}
              />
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
            <ListGroup.ItemSuffix />
          </UiListGroupPressableItem>
        </Link>
      </Fragment>
    )
  })
}
