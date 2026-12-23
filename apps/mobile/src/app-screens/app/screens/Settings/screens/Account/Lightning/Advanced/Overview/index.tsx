import { type Href, Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BoxIcon,
  DropletIcon,
  HistoryIcon,
  type LucideIcon,
  ReceiptTextIcon,
  RouteIcon,
  ServerIcon,
  WalletIcon,
} from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiPage } from '@/ui/UiPage'

type Item = { href: Href; icon: LucideIcon; title: string; description: string | null }

/**
 * The node as a tool: its on-chain wallet, invoices, outputs, history, payments and
 * invoices with its own parameters, routes and info.
 */
export default function Advanced() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Advanced')}>
      <AdvancedItems />
    </LightningScreen>
  )
}

function AdvancedItems() {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const { isTestNetwork } = useLightning(scope)
  const { native } = useLightningAssets(scope)

  const items: Item[] = [
    {
      href: {
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet',
        params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
      },
      icon: WalletIcon,
      title: t('Node wallet'),
      description: t('Receive and send on-chain from the node'),
    },
    {
      href: {
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/invoices',
        params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
      },
      icon: ReceiptTextIcon,
      title: t('Invoices'),
      description: t('Invoices you created'),
    },
    {
      href: {
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/utxos',
        params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
      },
      icon: BoxIcon,
      title: t('UTXOs'),
      // Named by the native asset once it is known.
      description: native
        ? t('On-chain outputs · {{symbol}} wallet and asset wallet', { symbol: native.symbol })
        : null,
    },
    {
      href: {
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/history',
        params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
      },
      icon: HistoryIcon,
      title: t('Node history'),
      description: t("The node's on-chain transactions"),
    },
    {
      href: {
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/custom-payment',
        params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
      },
      icon: ArrowUpRightIcon,
      title: t('Pay with parameters'),
      description: t('Retry time, maximum delay, partial amount and layers'),
    },
    {
      href: {
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/custom-invoice',
        params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
      },
      icon: ArrowDownLeftIcon,
      title: t('Invoice with parameters'),
      description: t('Label, CLTV, fallback address, preimage and private channels'),
    },
    {
      href: {
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/route-check',
        params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
      },
      icon: RouteIcon,
      title: t('Check route'),
      description: t('Find a route for a payment without paying'),
    },
    {
      href: {
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node',
        params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
      },
      icon: ServerIcon,
      title: t('Node info'),
      description: t('Node ID, network, version and peers'),
    },
    ...(isTestNetwork
      ? [
          {
            href: {
              pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/faucet',
              params: { accountGroupId: scope.accountGroupId, chainId: chain.id },
            },
            icon: DropletIcon,
            title: t('Faucet'),
            description: t('Test coins for this network'),
          } satisfies Item,
        ]
      : []),
  ]

  return (
    <UiPage isKeyboardAware>
      <ListGroup>
        {items.map((item, index) => (
          <Fragment key={item.title}>
            {index > 0 && <Separator />}
            <Link href={item.href} asChild>
              <UiListGroupPressableItem>
                <ListGroup.ItemPrefix>
                  <UiLucideIcon as={item.icon} size={20} className='text-accent' />
                </ListGroup.ItemPrefix>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle>{item.title}</ListGroup.ItemTitle>
                  {item.description !== null && (
                    <ListGroup.ItemDescription>{item.description}</ListGroup.ItemDescription>
                  )}
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix />
              </UiListGroupPressableItem>
            </Link>
          </Fragment>
        ))}
      </ListGroup>
    </UiPage>
  )
}
