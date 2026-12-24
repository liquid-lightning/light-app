import { CHAIN_FAMILIES, type ChainFamily } from '@repo/wallet-core'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { FamilyNetworkForm, familyUi } from '@/common/chain-families'

const isChainFamily = (value: unknown): value is ChainFamily =>
  CHAIN_FAMILIES.some(family => family === value)

/** Adds a network of the family in the URL, in that family's form. */
export default function AddNetwork() {
  const { t } = useTranslation()
  const { family } = useLocalSearchParams<'/settings/networks/add'>()

  // A link may name no family or an unknown one: the list asks which.
  if (!isChainFamily(family)) return <Redirect href='/settings/networks/all' />

  return (
    <>
      <Stack.Screen
        options={{ title: t('Add {{family}} network', { family: familyUi(family).name }) }}
      />
      <FamilyNetworkForm family={family} />
    </>
  )
}
