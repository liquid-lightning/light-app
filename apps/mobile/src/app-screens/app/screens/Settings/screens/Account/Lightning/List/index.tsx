import type { AccountGroupId } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, walletQueries } from '@/api/modules/wallet'
import { TurnOnLightningSheet } from '@/app-screens/app/components/TurnOnLightningSheet'
import { useAccountLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

import { NetworkRow } from './components/NetworkRow'

/** An account's Lightning on each network that offers it: the state of its node, or the way to turn it on. */
export default function AccountLightningList() {
  const { t } = useTranslation()
  const { accountGroupId } = useLocalSearchParams<'/settings/account/[accountGroupId]/lightning'>()
  const accounts = useQuery(walletQueries.accounts())
  // The id comes from the URL: only an account of this wallet is trusted.
  const account = accounts.data?.accountGroups.find(group => group.id === accountGroupId)

  return (
    <>
      <Stack.Screen
        options={{
          title: t('Lightning'),
          headerTitle: () => (
            <UiStackHeaderTitle subtitle={account?.name}>{t('Lightning')}</UiStackHeaderTitle>
          ),
        }}
      />
      {(() => {
        if (!accounts.data && accounts.isPending) return <LoadingPage />

        if (!accounts.data) {
          return (
            <UiPage isCentered>
              <UiEmptyError
                title={t('Something went wrong while reading the wallet. Try again.')}
                onRetry={() => void accounts.refetch()}
                isRetrying={accounts.isFetching}
              />
            </UiPage>
          )
        }

        if (!account) return <Redirect href='/settings' />

        return <LightningNetworks accountGroupId={account.id} />
      })()}
    </>
  )
}

function LightningNetworks({ accountGroupId }: { accountGroupId: AccountGroupId }) {
  const { t } = useTranslation()
  const chains = useAccountLightningChains(accountGroupId)
  // The network stays named while the sheet goes down.
  const [turningOn, setTurningOn] = useState<{ network: ScopedChain; isOpen: boolean } | null>(null)

  if (chains.some(chain => chain.isPending)) return <LoadingPage />

  // A network that could not say whether it offers Lightning is not left out silently.
  const shown = chains.filter(chain => chain.isAvailable || chain.error)

  if (shown.length === 0) {
    return (
      <Redirect
        href={{ pathname: '/settings/account/[accountGroupId]', params: { accountGroupId } }}
      />
    )
  }

  if (shown.every(chain => chain.error)) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load Lightning")}
          onRetry={() => shown.forEach(chain => chain.retry())}
        />
      </UiPage>
    )
  }

  return (
    <UiPage>
      <ListGroup>
        {shown.map(({ scopedChain, status, retry }, index) => (
          <Fragment key={scopedChain.chain.id}>
            {index > 0 && <Separator />}
            <NetworkRow
              scopedChain={scopedChain}
              status={status}
              onRetry={retry}
              onTurnOn={() => setTurningOn({ network: scopedChain, isOpen: true })}
            />
          </Fragment>
        ))}
      </ListGroup>
      {turningOn && (
        <TurnOnLightningSheet
          isOpen={turningOn.isOpen}
          onOpenChange={isOpen => setTurningOn(current => current && { ...current, isOpen })}
          networks={[turningOn.network]}
        />
      )}
    </UiPage>
  )
}

function LoadingPage() {
  const { t } = useTranslation()

  return (
    <UiPage scrollEnabled={false}>
      <UiSkeleton label={t('Loading')}>
        <UiSkeleton.List rows={2} prefix='avatar' hasDescription hasSeparators />
      </UiSkeleton>
    </UiPage>
  )
}
