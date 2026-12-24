import type { AccountGroupId } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Chip, ListGroup } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Props = {
  accountGroupId: AccountGroupId
  /** The networks it is on, by name; none when they could not be read. */
  networkNames: readonly string[]
}

/** The account's Lightning, one row whatever the number of networks; opens the list of them. */
export function LightningRow({ accountGroupId, networkNames }: Props) {
  const { t } = useTranslation()
  const isOn = networkNames.length > 0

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
          <UiDebossIcon icon={ZapIcon} tone={isOn ? 'accent' : 'muted'} isFilled />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle>{t('Lightning')}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription numberOfLines={1}>
            {isOn ? networkNames.join(', ') : t("Couldn't load Lightning")}
          </ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        {isOn && (
          <Chip size='sm' variant='soft' color='success' className='self-center'>
            {t('On')}
          </Chip>
        )}
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>
    </Link>
  )
}
