import {
  BottomSheet,
  type BottomSheetRef,
  Input,
  ListGroup,
  Separator,
  TagGroup,
  TextField,
} from 'heroui-native'
import { CircleCheckIcon, ZapIcon } from 'lucide-react-native'
import { Fragment, type Ref, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, type ScrollViewInstance, View } from 'react-native'

import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { AssetIcon } from '@/app-screens/app/screens/Home/screens/Overview/components/AssetIcon'
import { useFormatAmount } from '@/app-screens/app/screens/Home/screens/Overview/hooks/use-format-amount'
import type { AssetsSlot } from '@/app-screens/app/screens/Home/screens/Overview/slots'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

type HoldingSlot = Extract<AssetsSlot, { kind: 'holding' }>

/** One way to narrow the list: all, one network's, or those with Lightning. */
type FilterOption = {
  id: string
  label: string
  keeps: (slot: HoldingSlot) => boolean
  isLightning?: boolean
}

const ALL = 'all'
const LIGHTNING = 'lightning'

type Props = {
  ref: Ref<BottomSheetRef>
  /** The carousel's slides, in its order. */
  slots: readonly AssetsSlot[]
  /** The selected slide's key, marked in the list. */
  selectedKey: string | undefined
  /** The picked slide's position in `slots`. */
  onPick: (index: number) => void
}

const matches = (slot: HoldingSlot, query: string) => {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true

  return (
    slot.holding.symbol.toLowerCase().includes(needle) ||
    slot.holding.name.toLowerCase().includes(needle)
  )
}

const hasLightning = (slot: HoldingSlot) => positionOf(slot.holding, 'lightning') !== undefined

/**
 * Every asset the carousel holds, to jump to one: searched by symbol or name, narrowed to a
 * network or to those with Lightning, each with its total. Picking one moves the carousel there.
 */
export function AssetSearchSheet({ ref, slots, selectedKey, onPick }: Props) {
  const { t } = useTranslation()
  const formatAmount = useFormatAmount()
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [query, setQuery] = useState('')
  const [filterId, setFilterId] = useState(ALL)

  const holdings = slots.flatMap((slot, index) =>
    slot.kind === 'holding' ? [{ slot, index }] : [],
  )
  const networks = slots
    .map(slot => slot.scopedChain.chain)
    .filter((chain, index, chains) => chains.findIndex(other => other.id === chain.id) === index)
  const canFilterLightning = holdings.some(({ slot }) => hasLightning(slot))

  // A network filter only once there are networks to tell apart; Lightning only where it is.
  const all: FilterOption = { id: ALL, label: t('All'), keeps: () => true }
  const filters: FilterOption[] = [
    all,
    ...(networks.length > 1 ? networks : []).map(chain => ({
      id: chain.id,
      label: chain.name,
      keeps: (slot: HoldingSlot) => slot.scopedChain.chain.id === chain.id,
    })),
    ...(canFilterLightning
      ? [{ id: LIGHTNING, label: t('Lightning'), keeps: hasLightning, isLightning: true }]
      : []),
  ]
  const filter = filters.find(option => option.id === filterId) ?? all
  const shown = holdings.filter(({ slot }) => matches(slot, query) && filter.keeps(slot))

  return (
    <BottomSheet
      ref={ref}
      detents={[0.6, 1]}
      scrollableRef={scrollRef}
      // The list fills the sheet at each detent, under the sticky search.
      style={{ flex: 1 }}
      onDidDismiss={() => {
        setQuery('')
        setFilterId(ALL)
      }}
    >
      <BottomSheet.Content className='flex-1 px-0'>
        <BottomSheet.Header isSticky className='gap-3 px-5 pb-3'>
          <BottomSheet.Title>{t('Assets')}</BottomSheet.Title>
          <TextField>
            <Input
              value={query}
              onChangeText={setQuery}
              placeholder={t('Search {{total}} assets', { total: holdings.length })}
              accessibilityLabel={t('Search assets')}
              autoCapitalize='none'
              autoComplete='off'
              autoCorrect={false}
              clearButtonMode='while-editing'
              returnKeyType='search'
            />
          </TextField>
          {filters.length > 1 && (
            <TagGroup
              selectionMode='single'
              selectedKeys={[filter.id]}
              // A tap on the selected filter clears it, which shows all again.
              onSelectionChange={keys => setFilterId(String([...keys][0] ?? ALL))}
            >
              <TagGroup.List>
                {filters.map(option => (
                  <TagGroup.Item key={option.id} id={option.id}>
                    {option.isLightning && (
                      <UiLucideIcon as={ZapIcon} size={14} className='text-accent' />
                    )}
                    <TagGroup.ItemLabel>{option.label}</TagGroup.ItemLabel>
                  </TagGroup.Item>
                ))}
              </TagGroup.List>
            </TagGroup>
          )}
        </BottomSheet.Header>
        <BottomSheet.Body className='flex-1'>
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps='handled'
            contentContainerClassName='px-2 pb-6'
          >
            {(() => {
              if (shown.length === 0) return <UiEmptyNoData title={t('No assets match')} />

              return (
                <ListGroup variant='transparent'>
                  {shown.map(({ slot, index }, position) => (
                    <Fragment key={slot.key}>
                      {position > 0 && <Separator />}
                      <UiListGroupPressableItem
                        accessibilityState={{ selected: slot.key === selectedKey }}
                        onPress={() => onPick(index)}
                      >
                        <ListGroup.ItemPrefix>
                          <AssetIcon assetId={slot.holding.assetId} size={36} />
                        </ListGroup.ItemPrefix>
                        <ListGroup.ItemContent>
                          <ListGroup.ItemTitle numberOfLines={1}>
                            {slot.holding.symbol}
                          </ListGroup.ItemTitle>
                          <ListGroup.ItemDescription numberOfLines={1}>
                            {networks.length > 1
                              ? t('{{name}} · {{network}}', {
                                  name: slot.holding.name,
                                  network: slot.scopedChain.chain.name,
                                })
                              : slot.holding.name}
                          </ListGroup.ItemDescription>
                        </ListGroup.ItemContent>
                        <View className='flex-row items-center gap-2'>
                          {hasLightning(slot) && (
                            <UiLucideIcon
                              as={ZapIcon}
                              size={16}
                              className='text-accent'
                              accessibilityLabel={t('Lightning')}
                            />
                          )}
                          <UiText variant='body-medium' className='tabular-nums'>
                            {formatAmount(slot.holding.total, slot.holding.decimals)}
                          </UiText>
                          {/* The carousel's asset, as the account list marks the current account. */}
                          {slot.key === selectedKey && (
                            <UiLucideIcon as={CircleCheckIcon} size={18} className='text-success' />
                          )}
                        </View>
                      </UiListGroupPressableItem>
                    </Fragment>
                  ))}
                </ListGroup>
              )
            })()}
          </ScrollView>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}
