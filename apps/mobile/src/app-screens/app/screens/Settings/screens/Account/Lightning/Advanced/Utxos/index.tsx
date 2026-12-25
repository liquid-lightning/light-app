import { type LightningUtxo, type UtxoStatus } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Chip, ListGroup, Separator, TagGroup } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { AssetLabel } from '@/app-screens/app/components/AssetLabel'
import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { ADDRESS_EDGE } from '@/common/AddressText'
import { explorerTxUrl } from '@/common/chain-families'
import { useLightningAssets } from '@/common/lightning/use-lightning-assets'
import { type MsatDisplayAsset, useMsatFormat } from '@/common/lightning/use-msat-format'
import { openExplorer } from '@/common/open-explorer'
import { shortId } from '@/helpers/formatters'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { AdvancedScreen } from '../components/AdvancedScreen'
import { groupUtxos } from '../utxo-groups'

// light-app's filters and their order; confirmed shows first (`UtxoTab.kt:59,83`).
const FILTERS = ['unconfirmed', 'confirmed', 'spent', 'immature'] as const satisfies UtxoStatus[]
const DEFAULT_FILTER: UtxoStatus = 'confirmed'

/** The outputs of both node wallets by asset, one status at a time (light-app UTXOs tab). */
export default function Utxos() {
  const { t } = useTranslation()

  return (
    <AdvancedScreen title={t('UTXOs')}>
      <UtxosView />
    </AdvancedScreen>
  )
}

function UtxosView() {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { filter: filterParam } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/lightning/[chainId]/advanced/utxos'>()
  const filter = FILTERS.find(candidate => candidate === filterParam) ?? DEFAULT_FILTER
  const utxos = useQuery(lightningQueries.utxos(scope))
  // The tip orders the Lightning wallet's outputs, which carry a height only.
  const node = useQuery(lightningQueries.node(scope))
  const { providerAssets, assetOf } = useLightningAssets(scope)
  const { format } = useMsatFormat()

  const labels = {
    unconfirmed: t('Unconfirmed'),
    confirmed: t('Confirmed'),
    spent: t('Spent'),
    immature: t('Immature'),
  } satisfies Record<UtxoStatus, string>

  const emptyTitles = {
    unconfirmed: t('No unconfirmed outputs'),
    confirmed: t('No confirmed outputs'),
    spent: t('No spent outputs'),
    immature: t('No immature outputs'),
  } satisfies Record<UtxoStatus, string>

  const refresh = () => Promise.all([utxos.refetch(), node.refetch(), providerAssets.refetch()])

  return (
    <UiPage onRefresh={refresh} className='gap-5'>
      <TagGroup
        selectionMode='single'
        selectedKeys={[filter]}
        onSelectionChange={keys => {
          const next = FILTERS.find(candidate => keys.has(candidate))

          if (next) router.setParams({ filter: next })
        }}
      >
        <TagGroup.List>
          {FILTERS.map(status => (
            <TagGroup.Item key={status} id={status}>
              <TagGroup.ItemLabel>{labels[status]}</TagGroup.ItemLabel>
            </TagGroup.Item>
          ))}
        </TagGroup.List>
      </TagGroup>
      {(() => {
        if ((!utxos.data && utxos.isError) || (!providerAssets.data && providerAssets.isError)) {
          return (
            <UiEmptyError
              title={t("Couldn't load the outputs")}
              description={t('Something went wrong while reading the node. Try again.')}
              onRetry={() => void refresh()}
              isRetrying={utxos.isFetching || providerAssets.isFetching}
            />
          )
        }
        if (!utxos.data || !providerAssets.data) {
          return (
            <UiSkeleton label={t('Loading the outputs')}>
              <UiSkeleton.Line className='w-24' />
              <UiSkeleton.List rows={4} hasDescription suffixLines={1} hasSeparators />
            </UiSkeleton>
          )
        }

        const tip = node.data?.blockHeight
        const confirmationsOf = (utxo: LightningUtxo) => {
          if (utxo.confirmations !== null) return utxo.confirmations
          if (utxo.blockHeight === null) return 0

          return tip === undefined ? 1 : tip - utxo.blockHeight + 1
        }
        // Newest first: the fewest confirmations.
        const shown = utxos.data
          .filter(utxo => utxo.status === filter)
          .sort((a, b) => confirmationsOf(a) - confirmationsOf(b))

        if (!shown.length) return <UiEmptyNoData title={emptyTitles[filter]} />

        return groupUtxos(shown, assetId => assetOf(assetId).isNative).map(group => {
          const asset = assetOf(group.assetId)
          const symbol = group.isFeeBalance
            ? t('Fee balance ({{symbol}})', { symbol: asset.symbol })
            : asset.symbol

          return (
            <View key={group.key} className='gap-3'>
              <View className='flex-row items-center justify-between gap-3 px-1'>
                <AssetLabel asset={{ assetId: group.assetId, symbol }} />
                {/* What was spent adds up to nothing the node has. */}
                {filter !== 'spent' && (
                  <UiText variant='title-small' className='tabular-nums'>
                    {format(group.total, asset, { bare: true })}
                  </UiText>
                )}
              </View>
              <ListGroup>
                {group.utxos.map((utxo, index) => (
                  <Fragment key={`${utxo.txid}:${utxo.vout}`}>
                    {index > 0 && <Separator />}
                    <UtxoRow utxo={utxo} asset={asset} />
                  </Fragment>
                ))}
              </ListGroup>
            </View>
          )
        })
      })()}
    </UiPage>
  )
}

/** One output: where it is, what it is worth; pressing it opens its transaction in the explorer. */
function UtxoRow({ utxo, asset }: { utxo: LightningUtxo; asset: MsatDisplayAsset }) {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const explorerUrl = explorerTxUrl(chain, utxo.txid)

  return (
    <UiListGroupPressableItem
      isDisabled={explorerUrl === null}
      onPress={() => explorerUrl && openExplorer(explorerUrl)}
      accessibilityHint={explorerUrl ? t('Opens the explorer') : undefined}
    >
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle numberOfLines={1}>
          {`${shortId(utxo.txid, 6, 5)}:${utxo.vout}`}
        </ListGroup.ItemTitle>
        <ListGroup.ItemDescription numberOfLines={1}>
          {utxo.address === null ? '—' : shortId(utxo.address, ADDRESS_EDGE)}
        </ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix className='items-end gap-1'>
        <UiText variant='title-small' className='tabular-nums'>
          {format(utxo.amount, asset, { bare: true })}
        </UiText>
        {utxo.reserved && (
          <View className='self-end'>
            <Chip size='sm' variant='soft' color='default'>
              {t('Reserved')}
            </Chip>
          </View>
        )}
      </ListGroup.ItemSuffix>
    </UiListGroupPressableItem>
  )
}
