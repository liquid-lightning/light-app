import type { AccountGroupRecord } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Chip, ListGroup } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useAccountLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { AccountAvatar } from '@/common/AccountAvatar'
import { useConnectedDappCount } from '@/common/ConnectedDapps'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Props = {
  account: AccountGroupRecord
  /** The one Home shows. */
  isCurrent: boolean
}

/** One account in a list, with what is set up on it; opens its settings. */
export function AccountRow({ account, isCurrent }: Props) {
  const { t } = useTranslation()
  const hasLightning = useAccountLightningChains(account.id).some(({ isEnabled }) => isEnabled)
  const dappCount = useConnectedDappCount(account.id)
  const dapps = t('{{count}} dapp', { count: dappCount })

  return (
    <Link
      href={{
        pathname: '/settings/account/[accountGroupId]',
        params: { accountGroupId: account.id },
      }}
      asChild
    >
      <UiListGroupPressableItem
        accessibilityLabel={t('Open {{name}} settings', { name: account.name })}
        accessibilityState={{ selected: isCurrent }}
      >
        <ListGroup.ItemPrefix>
          <AccountAvatar account={account} />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <View className='flex-row items-center gap-2'>
            <ListGroup.ItemTitle className='shrink' numberOfLines={1}>
              {account.name}
            </ListGroup.ItemTitle>
            {isCurrent && (
              <Chip size='sm' variant='soft' color='default' className='self-center'>
                {t('Current')}
              </Chip>
            )}
          </View>
          {(hasLightning || dappCount > 0) && (
            <View className='flex-row items-center gap-1'>
              {hasLightning && (
                <UiLucideIcon as={ZapIcon} size={12} className='text-accent' fill='currentColor' />
              )}
              <ListGroup.ItemDescription className='shrink' numberOfLines={1}>
                {[hasLightning && t('Lightning'), dappCount > 0 && dapps]
                  .filter(Boolean)
                  .join(' · ')}
              </ListGroup.ItemDescription>
            </View>
          )}
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>
    </Link>
  )
}
