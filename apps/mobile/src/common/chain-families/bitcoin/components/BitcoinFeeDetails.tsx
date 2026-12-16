import { BITCOIN_FEE_SPEED_BLOCKS, type ChainFamilyModels } from '@repo/wallet-core'
import { Description } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { useFormatUnits } from '@/common/use-format-units'

type TargetBlocks = (typeof BITCOIN_FEE_SPEED_BLOCKS)[keyof typeof BITCOIN_FEE_SPEED_BLOCKS]

const TARGET_BLOCKS: readonly number[] = Object.values(BITCOIN_FEE_SPEED_BLOCKS)

const isTargetBlocks = (blocks: number): blocks is TargetBlocks => TARGET_BLOCKS.includes(blocks)

// The rate is per 1000 virtual bytes; people read it per vbyte.
const KVB_DECIMALS = 3

type Props = { details: ChainFamilyModels['bitcoin']['feeDetails'] }

/** A Bitcoin fee speed's line: how long it takes to confirm (a block every ~10 min), and its rate. */
export function BitcoinFeeDetails({ details }: Props) {
  const { t } = useTranslation()
  const formatUnits = useFormatUnits()
  const times = {
    144: t('~ 1 day'),
    6: t('~ 1 hour'),
    1: t('~ 10 min'),
  } satisfies Record<TargetBlocks, string>
  const rate = formatUnits(String(details.feeRateSatPerKvb), KVB_DECIMALS)

  return (
    <Description>
      {isTargetBlocks(details.targetBlocks)
        ? t('{{time}} · {{rate}} sat/vB', { time: times[details.targetBlocks], rate })
        : t('{{rate}} sat/vB', { rate })}
    </Description>
  )
}
