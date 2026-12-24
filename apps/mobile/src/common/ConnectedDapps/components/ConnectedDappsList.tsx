import type { AccountGroupId } from '@repo/wallet-core'
import type { Href } from 'expo-router'
import { Separator } from 'heroui-native'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { useConnectedDapps } from '../hooks/use-connected-dapps'
import { DappRow } from './DappRow'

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

  return renderRows(
    dapps.map((dapp, index) => (
      <Fragment key={dapp.sessionId}>
        {index > 0 && <Separator />}
        <DappRow dapp={dapp} href={dappHref(dapp.sessionId)} showsNetworks />
      </Fragment>
    )),
  )
}

/** Rows shaped like `DappRow`: avatar, name and site. */
function DappRowsSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading connected dapps')} className='gap-0'>
      <UiSkeleton.Rows
        rows={SKELETON_ROWS}
        prefix='avatar'
        hasDescription
        suffixLines={0}
        hasSeparators
      />
    </UiSkeleton>
  )
}
