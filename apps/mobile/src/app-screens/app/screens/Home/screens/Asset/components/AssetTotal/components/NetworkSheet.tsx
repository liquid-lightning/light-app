import { BottomSheet } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { LightningOffCard } from '@/app-screens/app/components/LightningOffCard'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { SplitLegend } from '@/app-screens/app/screens/Home/components/SplitLegend'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import { useLightningPlaces } from '@/app-screens/app/screens/Home/hooks/use-lightning-places'
import {
  type HeldPlace,
  type Token,
  tokenAt,
  type TokenPlace,
} from '@/app-screens/app/screens/Home/tokens'
import { explorerAssetUrl, familyUi, shownAssetId } from '@/common/chain-families'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { ExplorerLink } from '@/common/ExplorerLink'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import { UiText } from '@/ui/UiText'

import { NodeSheet } from './NodeSheet'
import { SplitGroove } from './SplitGroove'
import { TotalSheet, useLeaveSheets } from './TotalSheet'

type Props = {
  token: Token
  place: TokenPlace
  /** Opens the page's sheet that turns Lightning on. */
  onTurnOnLightning: (network: ScopedChain) => void
  onClosed: () => void
}

/** What the token is on one network: how much and where, its Lightning, its id there. */
export function NetworkSheet({ onClosed, ...details }: Props) {
  return (
    <TotalSheet onClosed={onClosed}>
      <NetworkDetails {...details} />
    </TotalSheet>
  )
}

function NetworkDetails({ token, place, onTurnOnLightning }: Omit<Props, 'onClosed'>) {
  const { t } = useTranslation()
  const { format, unitOf } = useFormatAmount()
  const { chain, scope } = place.scopedChain
  const lightning = useLightning(scope)
  const leave = useLeaveSheets()
  const part = place.state === 'held' ? tokenAt(token, place) : null
  const assetIdText = shownAssetId(chain, place.assetId)
  const explorerUrl = explorerAssetUrl(chain, place.assetId)

  return (
    <View className='gap-5'>
      <View className='flex-row items-center gap-3'>
        <UiDebossIcon icon={familyUi(chain.family).Icon} />
        <BottomSheet.Title className='flex-1'>
          {part &&
            t('{{network}} · {{amount}}', {
              amount: `${format(part.total, part)} ${unitOf(part)}`,
              network: chain.name,
            })}
          {!part && chain.name}
        </BottomSheet.Title>
      </View>
      {(() => {
        if (place.state === 'held') return null

        return (
          <UiText variant='body-medium' className='text-muted'>
            {place.state === 'loading' ? t('Syncing…') : t("Couldn't sync. Retrying…")}
          </UiText>
        )
      })()}
      {part && place.state === 'held' && <NetworkSplit token={part} place={place} />}
      {lightning.isAvailable && lightning.status?.state === 'off' && (
        <LightningOffCard
          title={t('Lightning is off on {{network}}', { network: chain.name })}
          symbol={token.symbol}
          onTurnOn={() => leave(() => onTurnOnLightning(place.scopedChain))}
        />
      )}
      {assetIdText !== null && (
        <DetailList>
          <CopyFactRow
            label={t('Asset ID')}
            value={assetIdText}
            copiedMessage={t('Asset ID copied')}
          />
        </DetailList>
      )}
      {explorerUrl !== null && <ExplorerLink url={explorerUrl} />}
    </View>
  )
}

/** The network's amount in the page's own terms, once Lightning takes part in it there. */
function NetworkSplit({ token, place }: { token: Token; place: HeldPlace }) {
  const [isNodeOpen, setIsNodeOpen] = useState(false)

  if (useLightningPlaces(token).length === 0) return null

  return (
    <View className='gap-2'>
      <SplitGroove token={token} />
      <SplitLegend token={token} onNodePress={() => setIsNodeOpen(true)} />
      {isNodeOpen && <NodeSheet place={place} namesNetwork onClosed={() => setIsNodeOpen(false)} />}
    </View>
  )
}
