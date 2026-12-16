import type { TransferRecipient as Recipient } from '@repo/wallet-core'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { FamilyRecipientDetails } from '@/common/chain-families'
import { UiText } from '@/ui/UiText'

// The address's ends, which people compare, stand out.
const ADDRESS_EDGE = 8

type Props = { recipient: Recipient }

/** Where a transfer goes: the full address, and what its family says about it. */
export function TransferRecipient({ recipient }: Props) {
  const { t } = useTranslation()
  const { address } = recipient

  return (
    <>
      <View className='gap-2'>
        <UiText variant='title-small'>{t('To')}</UiText>
        <ListGroup>
          <ListGroup.Item>
            <ListGroup.ItemContent>
              <UiText variant='body-medium' selectable>
                <UiText variant='body-medium' className='font-bold'>
                  {address.slice(0, ADDRESS_EDGE)}
                </UiText>
                <UiText variant='body-medium' className='text-muted'>
                  {address.slice(ADDRESS_EDGE, -ADDRESS_EDGE)}
                </UiText>
                <UiText variant='body-medium' className='font-bold'>
                  {address.slice(-ADDRESS_EDGE)}
                </UiText>
              </UiText>
            </ListGroup.ItemContent>
          </ListGroup.Item>
        </ListGroup>
      </View>

      <FamilyRecipientDetails recipient={recipient} />
    </>
  )
}
