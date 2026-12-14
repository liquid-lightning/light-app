import { Alert, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { UiText } from '@/ui/UiText'

// The address's ends, which people compare, stand out.
const ADDRESS_EDGE = 8

type Props = {
  address: string
  /** An explicit address shows everyone the amount and asset, so it is warned about. */
  isConfidential: boolean
}

/** Where a transfer goes: the full address, and a warning when it is explicit. */
export function TransferRecipient({ address, isConfidential }: Props) {
  const { t } = useTranslation()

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

      {!isConfidential && (
        <Alert status='warning'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t(
                'This address is explicit. Anyone can see the amount and asset of this transfer on the Liquid network.',
              )}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </>
  )
}
