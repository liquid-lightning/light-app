import type { TransferRecipient as Recipient } from '@repo/wallet-core'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AddressText } from '@/common/AddressText'
import { FamilyRecipientDetails } from '@/common/chain-families'
import { UiText } from '@/ui/UiText'

type Props = { recipient: Recipient }

/**
 * Where a transfer goes, and what its family says about it. The address is whole, not shortened:
 * one made to look alike matches at both ends.
 */
export function TransferRecipient({ recipient }: Props) {
  const { t } = useTranslation()

  return (
    <>
      <View className='gap-2'>
        <UiText variant='title-small'>{t('To')}</UiText>
        <ListGroup>
          <ListGroup.Item>
            <ListGroup.ItemContent>
              <AddressText address={recipient.address} />
            </ListGroup.ItemContent>
          </ListGroup.Item>
        </ListGroup>
      </View>

      <FamilyRecipientDetails recipient={recipient} />
    </>
  )
}
