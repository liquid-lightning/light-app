import type { Holding } from '@repo/wallet-core'
import { type Href, Link } from 'expo-router'
import { Button, Card } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiText } from '@/ui/UiText'

/** Lightning offered on the network and not turned on: what it is, who holds it, and the way on. */
export function LightningOffCard({
  scopedChain: { chain, scope },
  holding,
}: {
  scopedChain: ScopedChain
  holding: Holding
}) {
  const { t } = useTranslation()
  const href: Href = {
    pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
    params: { accountGroupId: scope.accountGroupId, chainId: scope.chainId },
  }

  return (
    <Card className='gap-4'>
      <View className='gap-1.5'>
        <View className='flex-row items-center gap-2'>
          <UiLucideIcon as={ZapIcon} size={18} className='text-accent' fill='currentColor' />
          <UiText variant='title-medium' className='flex-1'>
            {t('Lightning is off on {{network}}', { network: chain.name })}
          </UiText>
        </View>
        <UiText variant='body-medium' className='text-muted'>
          {t(
            'Send and receive {{symbol}} instantly. The service holds your Lightning balance, and its operator can spend it.',
            { symbol: holding.symbol },
          )}
        </UiText>
      </View>
      {/* Turning it on asks for the passcode after the custody terms: both live on its page. */}
      <View className='flex-row gap-2'>
        <Link href={href} asChild>
          <Button variant='tertiary' size='sm'>
            <UiLucideIcon as={ZapIcon} size={16} className='text-foreground' />
            <Button.Label>{t('Turn on')}</Button.Label>
          </Button>
        </Link>
        <Link href={href} asChild>
          <Button variant='tertiary' size='sm'>
            {t('Custody')}
          </Button>
        </Link>
      </View>
    </Card>
  )
}
