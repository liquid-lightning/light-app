import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AddressText } from '@/common/AddressText'
import { UiText } from '@/ui/UiText'

/**
 * Where money goes, read before it leaves. The address is whole, not shortened: one made to look
 * alike matches at both ends.
 */
export function RecipientWell({ address }: { address: string }) {
  const { t } = useTranslation()

  return (
    <View className='gap-2'>
      <UiText variant='title-small'>{t('To')}</UiText>
      <ListGroup>
        <ListGroup.Item>
          <ListGroup.ItemContent>
            <AddressText address={address} />
          </ListGroup.ItemContent>
        </ListGroup.Item>
      </ListGroup>
    </View>
  )
}
