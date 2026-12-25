import type { AssetId, ChainRecord } from '@repo/wallet-core'
import {
  BottomSheet,
  type BottomSheetRef,
  Button,
  Chip,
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

import type { AssetPlace } from '@/app-screens/app/screens/Home/hooks/use-asset-places'
import { AssetIcon } from '@/common/AssetIcon'
import { assetReference } from '@/helpers/caip'
import { cn } from '@/theme/utils'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

/** One asset of the list, as it reads there. */
export type AssetOption = {
  assetId: AssetId
  symbol: string
  name: string
  /** What the row says of it under its symbol, before its network; its name unless set. */
  subtitle?: string
  /** The networks it is on, never none, with its asset there. */
  networks: readonly (Pick<ChainRecord, 'id' | 'name'> & { assetId: AssetId })[]
  /** How much of it there is, formatted. */
  amount: string
  /** The amount is in raw units: nothing tells its decimals. */
  isRaw?: boolean
  /** Marked with the zap, and kept by the Lightning filter. */
  hasLightning: boolean
  /** On Home (unless set), among the other tokens, or hidden until asked for. */
  place?: AssetPlace
  isNew?: boolean
  /** It bears a known asset's ticker without being it. */
  copiesKnownSymbol?: boolean
}

/** One way to narrow the list: all, one network's, or those with Lightning. */
type FilterOption = {
  id: string
  label: string
  keeps: (option: AssetOption) => boolean
  isLightning?: boolean
}

const ALL = 'all'
const LIGHTNING = 'lightning'

type Props = {
  ref: Ref<BottomSheetRef>
  assets: readonly AssetOption[]
  /** The selected asset, marked in the list. */
  selectedId: string | undefined
  /** The caller dismisses the sheet. */
  onPick: (assetId: AssetId) => void
  /** Presents itself as it mounts, for a caller that mounts it to open it. */
  presentsOnMount?: boolean
  onDismissed?: () => void
}

// Fewer characters are in nearly every asset ID, by chance.
const MIN_ID_QUERY = 4

const matches = ({ name, networks, symbol }: AssetOption, query: string) => {
  const needle = query.trim().toLowerCase()

  return (
    symbol.toLowerCase().includes(needle) ||
    name.toLowerCase().includes(needle) ||
    (needle.length >= MIN_ID_QUERY &&
      networks.some(({ assetId }) => assetReference(assetId).toLowerCase().includes(needle)))
  )
}

/**
 * The app's one list of assets to pick from: searched by symbol, name or asset ID, narrowed to a network
 * or to those with Lightning, each with how much of it there is. Tokens anyone could have sent
 * come apart under "Other tokens", the hidden ones only once asked for.
 */
export function AssetSearchSheet({
  ref,
  assets,
  selectedId,
  onPick,
  presentsOnMount = false,
  onDismissed,
}: Props) {
  const { t } = useTranslation()
  const scrollRef = useRef<ScrollViewInstance>(null)
  const [query, setQuery] = useState('')
  const [filterId, setFilterId] = useState(ALL)
  const [showsHidden, setShowsHidden] = useState(false)

  const networks = assets
    .flatMap(asset => asset.networks)
    .filter(({ id }, index, all) => all.findIndex(other => other.id === id) === index)
  const canFilterLightning = assets.some(({ hasLightning }) => hasLightning)

  // A network filter only once there are networks to tell apart; Lightning only where it is.
  const all: FilterOption = { id: ALL, label: t('All'), keeps: () => true }
  const filters: FilterOption[] = [
    all,
    ...(networks.length > 1 ? networks : []).map(({ id, name }) => ({
      id,
      label: name,
      keeps: (option: AssetOption) => option.networks.some(network => network.id === id),
    })),
    ...(canFilterLightning
      ? [
          {
            id: LIGHTNING,
            label: t('Lightning'),
            keeps: ({ hasLightning }: AssetOption) => hasLightning,
            isLightning: true,
          },
        ]
      : []),
  ]
  const filter = filters.find(option => option.id === filterId) ?? all
  const kept = assets.filter(asset => matches(asset, query) && filter.keeps(asset))
  const expected = kept.filter(({ place = 'home' }) => place === 'home')
  const hidden = kept.filter(({ place }) => place === 'hidden')
  const others = [...kept.filter(({ place }) => place === 'other'), ...(showsHidden ? hidden : [])]

  const rowsOf = (options: readonly AssetOption[]) => (
    <ListGroup variant='transparent'>
      {options.map((asset, index) => (
        <Fragment key={asset.assetId}>
          {index > 0 && <Separator />}
          <AssetOptionRow
            asset={asset}
            isSelected={asset.assetId === selectedId}
            // Nothing to tell apart with one network.
            showsNetwork={networks.length > 1}
            onPress={() => onPick(asset.assetId)}
          />
        </Fragment>
      ))}
    </ListGroup>
  )

  return (
    <BottomSheet
      ref={ref}
      detents={[0.6, 1]}
      scrollableRef={scrollRef}
      // The list fills the sheet at each detent, under the sticky search.
      style={{ flex: 1 }}
      {...(presentsOnMount && { initialDetentIndex: 0 })}
      onDidDismiss={() => {
        setQuery('')
        setFilterId(ALL)
        setShowsHidden(false)
        onDismissed?.()
      }}
    >
      <BottomSheet.Content className='flex-1 px-0'>
        <BottomSheet.Header isSticky className='gap-3 px-5 pb-3'>
          <BottomSheet.Title>{t('Assets')}</BottomSheet.Title>
          <TextField>
            <Input
              value={query}
              onChangeText={setQuery}
              placeholder={t('Search {{total}} assets', { total: assets.length })}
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
              if (kept.length === 0) return <UiEmptyNoData title={t('No assets match')} />

              return (
                <>
                  {expected.length > 0 && rowsOf(expected)}
                  {others.length > 0 && (
                    <>
                      <View className='gap-1 px-3 pt-5 pb-1'>
                        <UiText variant='title-medium'>{t('Other tokens')}</UiText>
                        <UiText variant='body-small' className='text-muted'>
                          {t('Anyone can send you a token. Check the asset ID before you use one.')}
                        </UiText>
                      </View>
                      {rowsOf(others)}
                    </>
                  )}
                  {hidden.length > 0 && !showsHidden && (
                    <Button
                      variant='ghost'
                      className='mt-2 self-center'
                      onPress={() => setShowsHidden(true)}
                    >
                      {t('Show hidden: {{total}}', { total: hidden.length })}
                    </Button>
                  )}
                </>
              )
            })()}
          </ScrollView>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

type AssetOptionRowProps = {
  asset: AssetOption
  isSelected: boolean
  showsNetwork: boolean
  onPress: () => void
}

function AssetOptionRow({ asset, isSelected, showsNetwork, onPress }: AssetOptionRowProps) {
  const { t } = useTranslation()

  const description = (() => {
    if (asset.copiesKnownSymbol) return t('Same ticker, different asset')
    const name = asset.subtitle ?? asset.name
    const [network, ...others] = asset.networks

    if (!showsNetwork || !network) return name

    return t('{{name}} · {{network}}', {
      name,
      network:
        others.length > 0 ? t('{{count}} network', { count: asset.networks.length }) : network.name,
    })
  })()

  return (
    <UiListGroupPressableItem accessibilityState={{ selected: isSelected }} onPress={onPress}>
      <ListGroup.ItemPrefix>
        <AssetIcon assetId={asset.assetId} size={36} />
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <View className='flex-row items-center gap-2'>
          <ListGroup.ItemTitle className='shrink' numberOfLines={1}>
            {asset.symbol}
          </ListGroup.ItemTitle>
          {asset.isNew && (
            <Chip size='sm' variant='secondary' color='default'>
              {t('New')}
            </Chip>
          )}
        </View>
        <ListGroup.ItemDescription
          numberOfLines={1}
          className={cn(asset.copiesKnownSymbol && 'text-warning')}
        >
          {description}
        </ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <View className='flex-row items-center gap-2'>
        {asset.hasLightning && (
          <UiLucideIcon
            as={ZapIcon}
            size={16}
            className='text-accent'
            accessibilityLabel={t('Lightning')}
          />
        )}
        <View className='items-end'>
          <UiText variant='body-medium' className='tabular-nums'>
            {asset.amount}
          </UiText>
          {asset.isRaw && (
            <UiText variant='body-small' className='text-muted'>
              {t('raw units')}
            </UiText>
          )}
        </View>
        {/* Marked as the account list marks the current account. */}
        {isSelected && <UiLucideIcon as={CircleCheckIcon} size={18} className='text-success' />}
      </View>
    </UiListGroupPressableItem>
  )
}
