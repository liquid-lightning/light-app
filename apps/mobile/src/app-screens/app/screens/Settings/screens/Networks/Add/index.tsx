import { CHAIN_FAMILIES, type ChainFamily } from '@repo/wallet-core'
import { Link, useLocalSearchParams } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { FamilyNetworkForm, familyUi } from '@/common/chain-families'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSection from '@/ui/UiListGroup/section'
import { UiPage } from '@/ui/UiPage'

const isChainFamily = (value: unknown): value is ChainFamily =>
  CHAIN_FAMILIES.some(family => family === value)

/**
 * Adds a network: of which family first, then that family's form. The family
 * is in the URL, so going back returns to the picker.
 */
export default function AddNetwork() {
  const { family } = useLocalSearchParams<'/settings/networks/add'>()

  // A link may name no family or an unknown one: the picker asks.
  if (!isChainFamily(family)) return <FamilyPicker />

  return <FamilyNetworkForm family={family} />
}

function FamilyPicker() {
  const { t } = useTranslation()

  return (
    <UiPage>
      <UiListGroupSection title={t('Protocol')}>
        {CHAIN_FAMILIES.map((family, index) => (
          <Fragment key={family}>
            {index > 0 && <Separator />}
            <Link href={{ pathname: '/settings/networks/add', params: { family } }} push asChild>
              <UiListGroupPressableItem>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle>{familyUi(family).name}</ListGroup.ItemTitle>
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix />
              </UiListGroupPressableItem>
            </Link>
          </Fragment>
        ))}
      </UiListGroupSection>
    </UiPage>
  )
}
