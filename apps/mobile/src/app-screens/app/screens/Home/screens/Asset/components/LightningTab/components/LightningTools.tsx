import type { Holding } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { type Href, Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { DropletIcon, type LucideIcon, ReceiptTextIcon, ShieldIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import type { ScopedChain } from '@/api/modules/wallet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

const MARK_SIZE = 32

type Props = {
  scopedChain: ScopedChain
  holding: Holding
  isRunning: boolean
}

/** What else the asset's Lightning has: its invoices, test coins, and who holds the money. */
export function LightningTools({ scopedChain: { chain, scope }, holding, isRunning }: Props) {
  const { t } = useTranslation()
  const { isTestNetwork } = useLightning(scope)
  const waiting = useQuery({
    ...lightningQueries.invoices(scope),
    enabled: isRunning,
    select: invoices =>
      invoices.filter(({ assetId, status }) => assetId === holding.assetId && status === 'unpaid')
        .length,
  }).data
  const params = { accountGroupId: scope.accountGroupId, chainId: scope.chainId }

  return (
    <View className='gap-3'>
      <ListGroup>
        <ToolRow
          icon={ReceiptTextIcon}
          title={t('Invoices')}
          description={
            waiting ? t('{{count}} waiting to be paid', { count: waiting }) : t('None waiting')
          }
          href={{
            pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/invoices',
            params,
          }}
        />
        {isTestNetwork && (
          <>
            <Separator />
            <ToolRow
              icon={DropletIcon}
              title={t('Faucet')}
              description={t('Test {{symbol}} on {{network}}', {
                network: chain.name,
                symbol: holding.symbol,
              })}
              href={{
                pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/faucet',
                params: { ...params, assetId: holding.assetId },
              }}
            />
          </>
        )}
      </ListGroup>
      <View className='flex-row gap-2 px-1'>
        <UiLucideIcon as={ShieldIcon} size={16} className='text-muted mt-0.5' />
        <UiText variant='body-small' className='text-muted flex-1'>
          {t('The Lightning part is held by the service. The operator can spend it.')}{' '}
          <Link
            href={{ pathname: '/settings/account/[accountGroupId]/lightning/[chainId]', params }}
            asChild
          >
            <UiText variant='body-small' className='text-foreground font-medium'>
              {t('Custody')}
            </UiText>
          </Link>
        </UiText>
      </View>
    </View>
  )
}

function ToolRow({
  icon,
  title,
  description,
  href,
}: {
  icon: LucideIcon
  title: string
  description: string
  href: Href
}) {
  return (
    <Link href={href} asChild>
      <UiListGroupPressableItem>
        <ListGroup.ItemPrefix>
          <UiDeboss
            depth='shallow'
            on='raised'
            className='items-center justify-center'
            style={{ width: MARK_SIZE, height: MARK_SIZE }}
          >
            <UiLucideIcon as={icon} size={16} className='text-foreground' />
          </UiDeboss>
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle>{title}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription numberOfLines={1}>{description}</ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>
    </Link>
  )
}
