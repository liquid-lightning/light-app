import type { LightningScope } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button, Card, Skeleton } from 'heroui-native'
import { ChevronLeftIcon, ChevronRightIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { MsatAmount } from '@/app-screens/app/screens/Home/lightning/components/MsatAmount'
import { useLightningBalances } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { LightningCustodyLabel } from '@/common/Lightning/LightningCustodyLabel'
import { LightningNodeWait } from '@/common/Lightning/LightningNodeWait'
import { LightningStatusChip } from '@/common/Lightning/LightningStatusChip'
import { useLightning } from '@/common/Lightning/use-lightning'
import { useLightningNodeStatus } from '@/common/Lightning/use-lightning-node-status'
import { isRTL } from '@/core'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

/**
 * The account's Lightning under the wallet balance (plan §7.0): the node's
 * status, what it can send and receive per asset, creating and paying
 * invoices, and the moves between the wallet and the node. Nothing unless the
 * account enabled Lightning here.
 */
export function LightningCard() {
  const { scope } = useHome()
  const lightning = useLightning(scope)

  if (!lightning.isEnabled) return null

  return <EnabledLightningCard scope={scope} />
}

function EnabledLightningCard({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  // Showing Lightning connects the node, as light-app does in the foreground.
  const { status: node, failure, reconnect } = useLightningNodeStatus(scope)
  const isRunning = node?.state === 'on'
  const balances = useLightningBalances(scope, isRunning)

  return (
    <Card>
      <Link href='/lightning' asChild>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={t('Lightning')}
          accessibilityHint={t('Opens your Lightning balances and channels')}
          className='flex-row items-center gap-2'
        >
          <UiLucideIcon as={ZapIcon} size={18} className='text-accent' />
          <Card.Title className='flex-1'>{t('Lightning')}</Card.Title>
          {node && <LightningStatusChip status={node} onReconnect={reconnect} />}
          <UiLucideIcon
            as={isRTL ? ChevronLeftIcon : ChevronRightIcon}
            size={18}
            className='text-muted'
          />
        </Pressable>
      </Link>

      <Card.Body className='gap-3 pt-3'>
        {(() => {
          if (failure !== null) {
            return (
              <UiText variant='body-small' className='text-danger'>
                {failure}
              </UiText>
            )
          }

          if (!node) return <Skeleton className='h-12 rounded-lg' />

          if (node.state !== 'on') return <LightningNodeWait status={node} />

          const { rows } = balances

          if (!rows && balances.isError) {
            return (
              <UiText variant='body-small' className='text-danger'>
                {t("Couldn't load your Lightning balances.")}
              </UiText>
            )
          }

          if (!rows) return <Skeleton className='h-12 rounded-lg' />

          // Issued assets show once the node has any of them.
          const shown = rows.filter(
            row =>
              row.asset.isNative ||
              BigInt(row.inChannels) + BigInt(row.moving) + BigInt(row.onNode) > 0n,
          )

          return (
            <>
              <LightningCustodyLabel custody={node.custody} />
              {shown.map(row => (
                <View key={row.rawAssetId} className='gap-0.5'>
                  <View className='flex-row items-baseline justify-between gap-2'>
                    <UiText variant='title-small'>{row.asset.symbol}</UiText>
                    <MsatAmount variant='title-medium' msat={row.inChannels} asset={row.asset} />
                  </View>
                  <UiText variant='body-small' className='text-muted'>
                    {t('Can send {{send}} · Can receive {{receive}}', {
                      send: format(row.canSend, row.asset),
                      receive: format(row.canReceive, row.asset),
                    })}
                  </UiText>
                </View>
              ))}
            </>
          )
        })()}
      </Card.Body>

      {isRunning && (
        <Card.Footer className='gap-3 pt-3'>
          {/* light-app's Lightning card: "Create invoice" and "Pay invoice" (`MainTab.kt:331-332`). */}
          <View className='flex-row gap-3'>
            <Link href={{ pathname: '/receive', params: { rail: 'lightning' } }} asChild>
              <Button size='sm' className='flex-1'>
                <Button.Label>{t('Create invoice')}</Button.Label>
              </Button>
            </Link>
            <Link href='/send' asChild>
              <Button variant='secondary' size='sm' className='flex-1'>
                <Button.Label>{t('Pay invoice')}</Button.Label>
              </Button>
            </Link>
          </View>
          <View className='flex-row gap-3'>
            <Link href='/lightning/top-up' asChild>
              <Button variant='secondary' size='sm' className='flex-1'>
                <Button.Label>{t('Top up')}</Button.Label>
              </Button>
            </Link>
            <Link href='/lightning/withdraw' asChild>
              <Button variant='secondary' size='sm' className='flex-1'>
                <Button.Label>{t('Withdraw')}</Button.Label>
              </Button>
            </Link>
          </View>
        </Card.Footer>
      )}
    </Card>
  )
}
