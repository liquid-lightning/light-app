import type { ChainRecord } from '@repo/wallet-core'
import { Link, router } from 'expo-router'
import { Button, ListGroup } from 'heroui-native'
import { CheckIcon, InfoIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { chainServerHost, familyUi } from '@/common/chain-families'
import { UiDeboss } from '@/ui/UiDeboss'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

const MARK_SIZE = 36
const SETTINGS_ACTION = 'settings'

const settingsHref = (chain: ChainRecord) =>
  ({ pathname: '/settings/networks/[chainId]', params: { chainId: chain.id } }) as const

/** The only network of its family to use: the row opens its settings. */
export function NetworkRow({ chain }: { chain: ChainRecord }) {
  return (
    <Link href={settingsHref(chain)} asChild>
      <UiListGroupPressableItem>
        <NetworkRowContent chain={chain} />
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>
    </Link>
  )
}

type SelectableProps = {
  chain: ChainRecord
  isSelected: boolean
  isDisabled: boolean
  onSelect: () => void
}

/** One of its family's networks to pick from: the row picks it, its (i) opens its settings. */
export function SelectableNetworkRow({ chain, isSelected, isDisabled, onSelect }: SelectableProps) {
  const { t } = useTranslation()
  const settingsLabel = t('{{network}} settings', { network: chain.name })

  return (
    <UiListGroupPressableItem
      role='radio'
      accessibilityState={{ checked: isSelected, disabled: isDisabled }}
      isDisabled={isDisabled}
      onPress={onSelect}
      // The nested (i) is not reachable by a screen reader inside the row, so the row offers it.
      accessibilityActions={[{ name: SETTINGS_ACTION, label: settingsLabel }]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === SETTINGS_ACTION) router.push(settingsHref(chain))
      }}
    >
      <NetworkRowContent chain={chain} />
      <ListGroup.ItemSuffix>
        <View className='flex-row items-center gap-1'>
          {isSelected && <UiLucideIcon as={CheckIcon} size={20} className='text-success' />}
          <Link href={settingsHref(chain)} asChild>
            <Button variant='ghost' size='sm' isIconOnly accessibilityLabel={settingsLabel}>
              <UiLucideIcon as={InfoIcon} size={20} className='text-accent' />
            </Button>
          </Link>
        </View>
      </ListGroup.ItemSuffix>
    </UiListGroupPressableItem>
  )
}

/** The family's mark, the network's name and the server the wallet reads it from. */
function NetworkRowContent({ chain }: { chain: ChainRecord }) {
  return (
    <>
      <ListGroup.ItemPrefix>
        <UiDeboss
          depth='medium'
          on='raised'
          className='items-center justify-center'
          style={{ width: MARK_SIZE, height: MARK_SIZE }}
        >
          <UiLucideIcon as={familyUi(chain.family).Icon} size={18} className='text-foreground' />
        </UiDeboss>
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle numberOfLines={1}>{chain.name}</ListGroup.ItemTitle>
        <ListGroup.ItemDescription numberOfLines={1}>
          {chainServerHost(chain)}
        </ListGroup.ItemDescription>
      </ListGroup.ItemContent>
    </>
  )
}
