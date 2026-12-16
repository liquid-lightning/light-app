import type { AccountGroupId } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { ListGroup } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Props = {
  accountGroupId: AccountGroupId
  /** Whether the account enabled Lightning on any network. */
  isOn: boolean
}

/**
 * The account's Lightning page; the only Lightning entry before Enable, shown
 * where a network has a service.
 */
export function LightningMenuItem({ accountGroupId, isOn }: Props) {
  const { t } = useTranslation()
  const stateLabel = isOn ? t('On') : t('Off')

  return (
    <Link
      href={{
        pathname: '/settings/account/[accountGroupId]/lightning',
        params: { accountGroupId },
      }}
      asChild
    >
      <UiListGroupPressableItem>
        <ListGroup.ItemPrefix>
          <UiLucideIcon as={ZapIcon} size={20} className='text-warning' />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle>{t('Lightning')}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription>{stateLabel}</ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>
    </Link>
  )
}
