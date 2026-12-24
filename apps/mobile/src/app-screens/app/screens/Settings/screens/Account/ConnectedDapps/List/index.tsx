import type { AccountGroupRecord } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { ConnectedDappsList } from '@/common/ConnectedDapps'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

/** The dapps connected to one account; each opens its permissions. */
export default function ConnectedDappsListScreen() {
  const { t } = useTranslation()
  const { accountGroupId } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/connected-dapps'>()
  const accounts = useQuery(walletQueries.accounts())

  const { data } = accounts

  if (!data && accounts.isPending) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading the accounts')}>
          <UiSkeleton.List rows={3} prefix='avatar' hasDescription suffixLines={0} hasSeparators />
        </UiSkeleton>
      </UiPage>
    )
  }

  if (!data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load the accounts")}
          onRetry={() => void accounts.refetch()}
          isRetrying={accounts.isFetching}
        />
      </UiPage>
    )
  }

  // The id comes from the URL, so it may name no account, or one just removed.
  const group = data.accountGroups.find(candidate => candidate.id === accountGroupId)

  if (!group) return <Redirect href='/settings' />

  return <ConnectedDappsListContent group={group} />
}

function ConnectedDappsListContent({ group }: { group: AccountGroupRecord }) {
  const { t } = useTranslation()
  const title = t('Connected dapps')

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerTitle: () => <UiStackHeaderTitle subtitle={group.name}>{title}</UiStackHeaderTitle>,
        }}
      />
      <ConnectedDappsList
        accountGroupId={group.id}
        dappHref={sessionId => ({
          pathname: '/settings/account/[accountGroupId]/connected-dapps/[sessionId]',
          params: { accountGroupId: group.id, sessionId },
        })}
        renderState={state => <UiPage isCentered>{state}</UiPage>}
        renderRows={rows => (
          <UiPage>
            <ListGroup>{rows}</ListGroup>
          </UiPage>
        )}
      />
    </>
  )
}
