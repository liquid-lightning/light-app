import { CHAIN_FAMILIES } from '@repo/wallet-core'
import { router } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { familyUi } from '@/common/chain-families'
import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** Which family's network to add; each leads to that family's form. */
export function ProtocolSheet({ isOpen, onOpenChange }: Props) {
  const { t } = useTranslation()

  return (
    <UiBottomSheetControlled isOpen={isOpen} onOpenChange={onOpenChange} title={t('Protocol')}>
      <ListGroup variant='secondary'>
        {CHAIN_FAMILIES.map((family, index) => (
          <Fragment key={family}>
            {index > 0 && <Separator />}
            <UiListGroupValueItem
              title={familyUi(family).name}
              onPress={() => {
                onOpenChange(false)
                router.push({ pathname: '/settings/networks/add', params: { family } })
              }}
            />
          </Fragment>
        ))}
      </ListGroup>
    </UiBottomSheetControlled>
  )
}
