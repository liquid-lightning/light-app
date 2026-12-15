import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button, Chip } from 'heroui-native'
import { QrCodeIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { RefreshControl, ScrollView, View } from 'react-native'

import { refreshLightningData } from '@/api/modules/lightning'
import { walletMutations, walletQueries } from '@/api/modules/wallet'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useWaitingCount } from '@/app-screens/app/screens/Home/hooks/use-activity-feed'
import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'

import { AccountMenu } from './components/AccountMenu'
import { BalanceSection } from './components/BalanceSection'
import { ChainSelect } from './components/ChainSelect'
import { ConnectedDappsMenu } from './components/ConnectedDappsMenu'
import { LightningCard } from './components/LightningCard'
import { TokenList } from './components/TokenList'

export default function Overview() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { scope } = useHome()
  const portfolio = useQuery(walletQueries.portfolio(scope))
  const refreshPortfolio = useMutation(walletMutations.refreshPortfolio())
  const waitingCount = useWaitingCount(scope)

  return (
    <ScrollView
      className='bg-background flex-1'
      // The system insets the content by the safe area and the tab bar.
      contentInsetAdjustmentBehavior='automatic'
      contentContainerClassName='gap-6 pb-6'
      contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
      refreshControl={
        <RefreshControl
          refreshing={refreshPortfolio.isPending}
          // light-app's pull reads the node's funds, invoices and payments too (`MainTab.kt:204-210`).
          onRefresh={() => {
            refreshPortfolio.mutate(scope)
            void refreshLightningData(scope)
          }}
        />
      }
    >
      <View className='flex-row items-center justify-between gap-3'>
        <ChainSelect />
        <View className='flex-row items-center gap-1'>
          <Link href='/connect-dapp' asChild>
            <Button
              variant='ghost'
              size='sm'
              isIconOnly
              accessibilityLabel={t('Connect a dapp with WalletConnect')}
            >
              <UiLucideIcon as={QrCodeIcon} size={20} className='text-foreground' />
            </Button>
          </Link>
          <ConnectedDappsMenu />
          <AccountMenu />
        </View>
      </View>

      <BalanceSection portfolio={portfolio} isRefreshing={refreshPortfolio.isPending} />

      <LightningCard />

      <View className='flex-row gap-3'>
        <Link href='/receive' asChild>
          <Button variant='secondary' className='flex-1'>
            <Button.Label>{t('Receive')}</Button.Label>
          </Button>
        </Link>
        <Link href='/send' asChild>
          <Button variant='secondary' className='flex-1'>
            <Button.Label>{t('Send')}</Button.Label>
          </Button>
        </Link>
        <Link href='/activity' asChild>
          <Button variant='secondary' className='flex-1'>
            <Button.Label>{t('Activity')}</Button.Label>
            {waitingCount > 0 && (
              <Chip size='sm' accessibilityLabel={t('{{count}} pending', { count: waitingCount })}>
                {String(waitingCount)}
              </Chip>
            )}
          </Button>
        </Link>
      </View>

      <TokenList portfolio={portfolio} />
    </ScrollView>
  )
}
