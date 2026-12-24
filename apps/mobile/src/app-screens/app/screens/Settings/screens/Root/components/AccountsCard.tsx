import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { AccountRow } from '@/app-screens/app/screens/Settings/components/AccountRow'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'
import { UiSkeleton } from '@/ui/UiSkeleton'

/** The current account, and the way to the others. */
export function AccountsCard() {
  const { t } = useTranslation()
  const accounts = useQuery(walletQueries.accounts())
  const { data } = accounts

  if (!data && accounts.isPending) {
    return (
      <UiSkeleton label={t('Loading the accounts')}>
        <ListGroup>
          <UiSkeleton.Rows rows={1} prefix='avatar' hasDescription suffixLines={0} />
          <Separator />
          <UiSkeleton.Rows rows={1} />
        </ListGroup>
      </UiSkeleton>
    )
  }

  if (!data) {
    return (
      <ListGroup>
        <UiEmptyError
          title={t("Couldn't load the accounts")}
          onRetry={() => void accounts.refetch()}
          isRetrying={accounts.isFetching}
        />
      </ListGroup>
    )
  }

  const current = data.accountGroups.find(group => group.id === data.selectedAccountGroupId)

  return (
    <ListGroup>
      {current && (
        <>
          <AccountRow account={current} isCurrent />
          <Separator />
        </>
      )}
      <Link href='/settings/accounts' asChild>
        <UiListGroupValueItem title={t('All accounts')} value={String(data.accountGroups.length)} />
      </Link>
    </ListGroup>
  )
}
