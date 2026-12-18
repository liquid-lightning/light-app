import type { LightningScope } from '@repo/wallet-core'
import { Stack } from 'expo-router'
import { SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useAccountLightningChain } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/components/AccountLightningChainGuard'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { CustodyAlert } from './components/CustodyAlert'
import { EnableLightning } from './components/EnableLightning'
import { LightningChannels } from './components/LightningChannels'
import { NetworkSelect } from './components/NetworkSelect'
import { NodeStatus } from './components/NodeStatus'

/**
 * An account's Lightning on one network, picked on the page: the custody text,
 * Enable, and the node's status and channels once on; or that the network
 * offers no Lightning.
 */
export default function AccountLightning() {
  const { t } = useTranslation()
  const { scope } = useAccountLightningChain()

  return (
    <>
      <Stack.Screen options={{ title: t('Lightning') }} />
      <UiPage>
        <NetworkSelect />
        <ChainLightning scope={scope} />
      </UiPage>
    </>
  )
}

/** The network's Lightning under the network picker: its own loading and failure in place. */
function ChainLightning({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const lightning = useLightning(scope)

  if (lightning.isPending) {
    return (
      <UiSkeleton label={t('Loading')}>
        <SkeletonGroup.Item className='h-64 w-full rounded-3xl' />
        <UiSkeleton.Button size='lg' />
      </UiSkeleton>
    )
  }

  // Not knowing whether the network offers Lightning, or whether it is on, must
  // neither say it is unavailable nor offer Enable.
  if (lightning.error) {
    return <UiEmptyError title={t("Couldn't load Lightning")} onRetry={lightning.retry} />
  }

  if (!lightning.isAvailable) {
    return <UiEmptyNoData title={t("Lightning isn't available on this network.")} />
  }

  const { isEnabled } = lightning

  return (
    <>
      {isEnabled && <NodeStatus scope={scope} />}

      {isEnabled && <LightningChannels scope={scope} />}

      <CustodyAlert />

      {!isEnabled && <EnableLightning scope={scope} />}
    </>
  )
}
