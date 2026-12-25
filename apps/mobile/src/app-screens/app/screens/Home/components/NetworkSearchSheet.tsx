import type { ChainId, ChainRecord } from '@repo/wallet-core'
import {
  BottomSheet,
  type BottomSheetRef,
  Input,
  ListGroup,
  Separator,
  TextField,
} from 'heroui-native'
import { CircleCheckIcon } from 'lucide-react-native'
import { Fragment, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native'

import { familyUi } from '@/common/chain-families'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

// Fewer are found at a glance.
const MIN_SEARCHED = 6
// The rows scroll once they are taller than this share of the screen.
const MAX_LIST_SHARE = 0.6

/** One network of the list, as it reads there. */
export type NetworkOption = {
  chain: ChainRecord
  /** What to know of it before it is picked. */
  note?: string
  /** What there is on it, formatted. */
  amount?: string
}

type Props = {
  title: string
  description?: string
  networks: readonly NetworkOption[]
  /** Marked in the list; none before the first pick. */
  selectedId?: ChainId | undefined
  /** Called once the sheet is on its way down. */
  onPick: (chainId: ChainId) => void
  /** The caller unmounts it: mounting it presents it. */
  onClosed: () => void
}

/** The app's one list of networks to pick from, for a step that needs one. */
export function NetworkSearchSheet({
  title,
  description,
  networks,
  selectedId,
  onPick,
  onClosed,
}: Props) {
  const { t } = useTranslation()
  const { height } = useWindowDimensions()
  const sheetRef = useRef<BottomSheetRef>(null)
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const found = networks.filter(({ chain }) => chain.name.toLowerCase().includes(needle))

  return (
    <BottomSheet
      ref={sheetRef}
      initialDetentIndex={0}
      scrollableRef={scrollRef}
      onDidDismiss={onClosed}
    >
      <BottomSheet.Content>
        <BottomSheet.Body className='gap-3'>
          <View className='gap-1'>
            <BottomSheet.Title>{title}</BottomSheet.Title>
            {description !== undefined && (
              <BottomSheet.Description>{description}</BottomSheet.Description>
            )}
          </View>
          {networks.length >= MIN_SEARCHED && (
            <TextField>
              <Input
                value={query}
                onChangeText={setQuery}
                placeholder={t('Search {{total}} networks', { total: networks.length })}
                accessibilityLabel={t('Search networks')}
                autoCapitalize='none'
                autoComplete='off'
                autoCorrect={false}
                clearButtonMode='while-editing'
                returnKeyType='search'
              />
            </TextField>
          )}
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps='handled'
            className='-mx-3'
            style={{ maxHeight: height * MAX_LIST_SHARE, flexGrow: 0 }}
          >
            {found.length === 0 && <UiEmptyNoData title={t('No networks match')} />}
            <ListGroup variant='transparent'>
              {found.map(({ chain, note, amount }, index) => {
                const isSelected = chain.id === selectedId

                return (
                  <Fragment key={chain.id}>
                    {index > 0 && <Separator />}
                    <UiListGroupPressableItem
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => {
                        void sheetRef.current?.dismiss().catch(() => {})
                        onPick(chain.id)
                      }}
                    >
                      <ListGroup.ItemPrefix>
                        <UiLucideIcon
                          as={familyUi(chain.family).Icon}
                          size={20}
                          className='text-muted'
                        />
                      </ListGroup.ItemPrefix>
                      <ListGroup.ItemContent>
                        <ListGroup.ItemTitle numberOfLines={1}>{chain.name}</ListGroup.ItemTitle>
                        {note !== undefined && (
                          <ListGroup.ItemDescription>{note}</ListGroup.ItemDescription>
                        )}
                      </ListGroup.ItemContent>
                      <View className='flex-row items-center gap-2'>
                        {amount !== undefined && (
                          <UiText variant='body-medium' className='tabular-nums'>
                            {amount}
                          </UiText>
                        )}
                        {isSelected && (
                          <UiLucideIcon as={CircleCheckIcon} size={18} className='text-success' />
                        )}
                      </View>
                    </UiListGroupPressableItem>
                  </Fragment>
                )
              })}
            </ListGroup>
          </ScrollView>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}
