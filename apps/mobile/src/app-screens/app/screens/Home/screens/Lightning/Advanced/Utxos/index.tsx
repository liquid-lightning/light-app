import { type LightningUtxo, type UtxoStatus } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { ListGroup, Separator, TagGroup } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningAssets } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import type { MsatDisplayAsset } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { MsatAmount } from '@/app-screens/app/screens/Home/screens/Lightning/Advanced/components/MsatAmount'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { explorerTxUrl } from '@/common/chain-families'
import { openExplorer } from '@/common/open-explorer'
import { shortId } from '@/helpers/formatters'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiEmptyNoData from '@/ui/UiEmpty/no-data'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

// light-app's filters and their order; confirmed shows first (`UtxoTab.kt:59,83`).
const FILTERS = ['unconfirmed', 'confirmed', 'spent', 'immature'] as const satisfies UtxoStatus[]
const DEFAULT_FILTER: UtxoStatus = 'confirmed'

/** The outputs of both node wallets, one status at a time (light-app UTXOs tab). */
export default function Utxos() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('UTXOs')}>
      <UtxosView />
    </LightningScreen>
  )
}

function UtxosView() {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const { filter: filterParam } = useLocalSearchParams<'/lightning/[chainId]/advanced/utxos'>()
  const filter = FILTERS.find(candidate => candidate === filterParam) ?? DEFAULT_FILTER
  const utxos = useQuery(lightningQueries.utxos(scope))
  // The tip orders the Lightning wallet's outputs, which carry a height only.
  const node = useQuery(lightningQueries.node(scope))
  const { native, providerAssets, assetOf } = useLightningAssets(scope)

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
    <UiPage isKeyboardAware onRefresh={refresh}>
      {native && (
        <UiText variant='body-medium' className='text-muted'>
          {t('On-chain outputs · {{symbol}} wallet and asset wallet', { symbol: native.symbol })}
        </UiText>
      )}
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
            />
          )
        }
        if (!utxos.data || !providerAssets.data) {
          return (
            <UiSkeleton label={t('Loading the outputs')}>
              <UiSkeleton.List rows={6} hasDescription suffixLines={3} hasSeparators />
            </UiSkeleton>
          )
        }

        const tip = node.data?.blockHeight
        const confirmationsOf = (utxo: LightningUtxo) => {
          if (utxo.confirmations !== null) return utxo.confirmations
          if (utxo.blockHeight === null) return 0

          return tip === undefined ? 1 : tip - utxo.blockHeight + 1
        }
        // Newest first: unconfirmed on top, then the fewest confirmations.
        const shown = utxos.data
          .filter(utxo => utxo.status === filter)
          .sort((a, b) => confirmationsOf(a) - confirmationsOf(b))

        if (!shown.length) return <UiEmptyNoData title={emptyTitles[filter]} />

        return (
          <ListGroup>
            {shown.map((utxo, index) => (
              <Fragment key={`${utxo.wallet}:${utxo.txid}:${utxo.vout}`}>
                {index > 0 && <Separator />}
                <UtxoRow
                  utxo={utxo}
                  asset={assetOf(utxo.assetId)}
                  statusLabel={labels[utxo.status]}
                />
              </Fragment>
            ))}
          </ListGroup>
        )
      })()}
    </UiPage>
  )
}

type RowProps = {
  utxo: LightningUtxo
  asset: MsatDisplayAsset
  statusLabel: string
}

function UtxoRow({ utxo, asset, statusLabel }: RowProps) {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()
  const explorerUrl = explorerTxUrl(chain, utxo.txid)

  // Which wallet holds the output, and for the native asset which coin it is (light-app's tag).
  const tag = (() => {
    if (utxo.wallet === 'lightning') {
      return t('{{symbol}} · Lightning wallet', { symbol: asset.symbol })
    }

    return asset.isNative
      ? t('{{symbol}} · asset wallet', { symbol: asset.symbol })
      : t('Asset wallet')
  })()

  const status = utxo.reserved ? t('{{status}} · reserved', { status: statusLabel }) : statusLabel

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
          {utxo.address ?? '—'}
        </ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix>
        <View className='items-end gap-0.5'>
          <MsatAmount msat={utxo.amount} asset={asset} variant='body-medium' />
          <UiText variant='caption2' className='text-muted'>
            {status}
          </UiText>
          <UiText variant='caption3' className='text-muted'>
            {tag}
          </UiText>
        </View>
      </ListGroup.ItemSuffix>
    </UiListGroupPressableItem>
  )
}
