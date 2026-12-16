import { type ChainFamilyModels, LIQUID_FEE_SPEED_BLOCKS } from '@repo/wallet-core'
import { Description } from 'heroui-native'
import { useTranslation } from 'react-i18next'

type TargetBlocks = (typeof LIQUID_FEE_SPEED_BLOCKS)[keyof typeof LIQUID_FEE_SPEED_BLOCKS]

const TARGET_BLOCKS: readonly number[] = Object.values(LIQUID_FEE_SPEED_BLOCKS)

const isTargetBlocks = (blocks: number): blocks is TargetBlocks => TARGET_BLOCKS.includes(blocks)

type Props = { details: ChainFamilyModels['liquid']['feeDetails'] }

/** A Liquid fee speed's line: how long it takes to confirm, a block a minute. */
export function LiquidFeeDetails({ details: { targetBlocks } }: Props) {
  const { t } = useTranslation()
  const times = {
    60: t('~ 1 hour'),
    10: t('~ 10 min'),
    1: t('~ 1 min'),
  } satisfies Record<TargetBlocks, string>

  if (!isTargetBlocks(targetBlocks)) return null

  return <Description>{times[targetBlocks]}</Description>
}
