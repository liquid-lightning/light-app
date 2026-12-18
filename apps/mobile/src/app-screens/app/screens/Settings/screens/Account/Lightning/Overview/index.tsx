import type { AccountGroupId, LightningScope } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { CustodyAlert } from './components/CustodyAlert'
import { EnableLightning } from './components/EnableLightning'
import { LightningChannels } from './components/LightningChannels'
import { NodeStatus } from './components/NodeStatus'

/**
 * An account's Lightning on each family's selected network that offers it:
 * the custody text, Enable, and the node's status once on.
 */
export default function AccountLightning() {
  const { t } = useTranslation()

  return (
    <>
      <Stack.Screen options={{ title: t('Lightning') }} />
      <AccountLightningPage />
    </>
  )
}

function AccountLightningPage() {
  const { t } = useTranslation()
  const { accountGroupId } = useLocalSearchParams<'/settings/account/[accountGroupId]/lightning'>()
  const accounts = useQuery(walletQueries.accounts())
  // The id comes from the URL: only an account of this wallet is trusted.
  const account = accounts.data?.accountGroups.find(group => group.id === accountGroupId)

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

  return <AccountLightningChains accountGroupId={account.id} />
}

/** The custody disclosure and the action under it, still reading. */
function LightningSkeleton() {
  const { t } = useTranslation()

  return (
    <UiSkeleton label={t('Loading')}>
      <SkeletonGroup.Item className='h-64 w-full rounded-3xl' />
      <UiSkeleton.Button size='lg' />
    </UiSkeleton>
  )
}

function LoadingPage() {
  return (
    <UiPage scrollEnabled={false}>
      <LightningSkeleton />
    </UiPage>
  )
}

/** Every network that offers Lightning, each with its own node; one shows without its name. */
function AccountLightningChains({ accountGroupId }: { accountGroupId: AccountGroupId }) {
  const { t } = useTranslation()
  const chains = useLightningChains(accountGroupId)
  const offering = chains.filter(chain => chain.isAvailable)
  const unread = chains.filter(chain => chain.availability === undefined)

  if (offering.length === 0 && unread.some(chain => chain.isPending)) return <LoadingPage />

  // Not knowing whether a network offers Lightning must not say it is unavailable.
  if (offering.length === 0 && unread.some(chain => chain.error)) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load Lightning")}
          onRetry={() => unread.forEach(chain => chain.retry())}
        />
      </UiPage>
    )
  }

  if (offering.length === 0) {
    return (
      <UiPage isCentered>
        <UiEmptyNoData title={t("Lightning isn't available on this network.")} />
      </UiPage>
    )
  }

  const [only] = offering

  if (only && offering.length === 1) {
    return <AccountLightningContent scope={only.scopedChain.scope} />
  }

  return (
    <UiPage className='gap-8'>
      {offering.map(({ scopedChain: { chain, scope } }) => (
        <View key={chain.id} className='gap-6'>
          <UiText variant='overline2' className='text-muted tracking-widest uppercase'>
            {chain.name}
          </UiText>
          <ChainLightning scope={scope} />
        </View>
      ))}
    </UiPage>
  )
}

/** The one network's Lightning, as the whole page: the node's status once on, the custody text, and Enable before. */
function AccountLightningContent({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const lightning = useLightning(scope)

  if (lightning.isPending) return <LoadingPage />

  // Not knowing whether Lightning is on must not offer Enable.
  if (lightning.error) {
    return (
      <UiPage isCentered>
        <UiEmptyError title={t("Couldn't load Lightning")} onRetry={lightning.retry} />
      </UiPage>
    )
  }

  return (
    <UiPage>
      <ChainLightningBody scope={scope} isEnabled={lightning.isEnabled} />
    </UiPage>
  )
}

/** One network's Lightning among several: its own loading and failure in place. */
function ChainLightning({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const lightning = useLightning(scope)

  if (lightning.isPending) return <LightningSkeleton />

  // Not knowing whether Lightning is on must not offer Enable.
  if (lightning.error) {
    return <UiEmptyError title={t("Couldn't load Lightning")} onRetry={lightning.retry} />
  }

  return <ChainLightningBody scope={scope} isEnabled={lightning.isEnabled} />
}

/** The node's status and channels once on, the custody text, and Enable before. */
function ChainLightningBody({ scope, isEnabled }: { scope: LightningScope; isEnabled: boolean }) {
  return (
    <>
      {isEnabled && <NodeStatus scope={scope} />}

      {isEnabled && <LightningChannels scope={scope} />}

      <CustodyAlert />

      {!isEnabled && <EnableLightning scope={scope} />}
    </>
  )
}
