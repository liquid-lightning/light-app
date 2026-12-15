import { type Href, Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import {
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

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useLightningAssets } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { useLightning } from '@/common/Lightning/use-lightning'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'

type Item = { href: Href; icon: LucideIcon; title: string; description: string | null }

/** The node as a tool: its on-chain wallet, invoices, outputs, history, routes and info. */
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
  const { scope } = useHome()
  const { isTestNetwork } = useLightning(scope)
  const { native } = useLightningAssets(scope)

  const items: Item[] = [
    {
      href: '/lightning/advanced/node-wallet',
      icon: WalletIcon,
      title: t('Node wallet'),
      description: t('Receive and send on-chain from the node'),
    },
    {
      href: '/lightning/advanced/invoices',
      icon: ReceiptTextIcon,
      title: t('Invoices'),
      description: t('Invoices you created'),
    },
    {
      href: '/lightning/advanced/utxos',
      icon: BoxIcon,
      title: t('UTXOs'),
      // Named by the native asset once it is known.
      description: native
        ? t('On-chain outputs · {{symbol}} wallet and asset wallet', { symbol: native.symbol })
        : null,
    },
    {
      href: '/lightning/advanced/history',
      icon: HistoryIcon,
      title: t('Node history'),
      description: t("The node's on-chain transactions"),
    },
    {
      href: '/lightning/advanced/route-check',
      icon: RouteIcon,
      title: t('Check route'),
      description: t('Find a route for a payment without paying'),
    },
    {
      href: '/lightning/advanced/node',
      icon: ServerIcon,
      title: t('Node info'),
      description: t('Node ID, network, version and peers'),
    },
    ...(isTestNetwork
      ? [
          {
            href: '/lightning/advanced/faucet',
            icon: DropletIcon,
            title: t('Faucet'),
            description: t('Test coins for this network'),
          } satisfies Item,
        ]
      : []),
  ]

  return (
    <PageFrame>
      <ListGroup>
        {items.map((item, index) => (
          <Fragment key={item.title}>
            {index > 0 && <Separator />}
            <Link href={item.href} asChild>
              <ListGroup.Item>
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
              </ListGroup.Item>
            </Link>
          </Fragment>
        ))}
      </ListGroup>
    </PageFrame>
  )
}
