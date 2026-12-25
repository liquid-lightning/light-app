import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button } from 'heroui-native'
import { ArrowDownLeftIcon, ArrowUpRightIcon, RouteIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { ActionCapsule } from '@/app-screens/app/components/ActionCapsule'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { AdvancedScreen } from '../components/AdvancedScreen'
import { NodeFacts, NodeFactsSkeleton } from './components/NodeFacts'
import { NodeFunds } from './components/NodeFunds'
import { NodeHistoryPreview } from './components/NodeHistoryPreview'

/**
 * The node itself, read as an asset's page is: what it is, what can be done with it (payments and
 * invoices with their own parameters, a route tried without paying), what it holds on chain, and
 * what moved there.
 */
export default function Advanced() {
  const { t } = useTranslation()

  return (
    <AdvancedScreen title={t('Advanced')}>
      <NodePage />
    </AdvancedScreen>
  )
}

function NodePage() {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const params = { accountGroupId: scope.accountGroupId, chainId: chain.id }
  const node = useQuery(lightningQueries.node(scope))
  const utxos = useQuery(lightningQueries.utxos(scope))
  const history = useQuery(lightningQueries.nodeHistory(scope))
  const { native, providerAssets } = useLightningAssets(scope)

  if ((!node.data && node.isError) || (!providerAssets.data && providerAssets.isError)) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't read your node")}
          description={t('Something went wrong while reading the node. Try again.')}
          onRetry={() => void Promise.all([node.refetch(), providerAssets.refetch()])}
          isRetrying={node.isFetching || providerAssets.isFetching}
        />
      </UiPage>
    )
  }

  if (!node.data || !providerAssets.data || !native) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading the node info')} className='gap-5'>
          <NodeFactsSkeleton />
          <View className='gap-2.5'>
            <UiSkeleton.Button size='lg' />
            <UiSkeleton.Button size='lg' />
          </View>
        </UiSkeleton>
      </UiPage>
    )
  }

  return (
    <UiPage
      className='gap-5'
      onRefresh={() =>
        Promise.all([node.refetch(), providerAssets.refetch(), utxos.refetch(), history.refetch()])
      }
    >
      <NodeFacts node={node.data} native={native} />
      <View className='gap-2.5'>
        <ActionCapsule
          actions={[
            {
              id: 'pay',
              icon: ArrowUpRightIcon,
              label: t('Pay'),
              href: {
                pathname:
                  '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/custom-payment',
                params,
              },
            },
            {
              id: 'invoice',
              icon: ArrowDownLeftIcon,
              label: t('Invoice'),
              href: {
                pathname:
                  '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/custom-invoice',
                params,
              },
            },
          ]}
        />
        <Link
          href={{
            pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/route-check',
            params,
          }}
          asChild
        >
          <Button size='lg' variant='tertiary'>
            <UiLucideIcon as={RouteIcon} size={18} className='text-foreground' />
            <Button.Label>{t('Check route')}</Button.Label>
          </Button>
        </Link>
      </View>
      <NodeFunds utxos={utxos} />
      <NodeHistoryPreview history={history} />
    </UiPage>
  )
}
