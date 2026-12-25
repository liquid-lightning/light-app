import type { AssetId } from '@repo/wallet-core'
import { BottomSheet, ListGroup, Separator } from 'heroui-native'
import { ServerIcon } from 'lucide-react-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { tokenSplitOf } from '@/app-screens/app/screens/Home/asset-lightning'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import {
  type HeldPlace,
  largestFirst,
  type Token,
  tokenAt,
} from '@/app-screens/app/screens/Home/tokens'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

import { NodeSheet } from './NodeSheet'
import { TotalSheet } from './TotalSheet'

type Props = {
  token: Token
  /** The networks whose node holds the token: more than one. */
  places: readonly HeldPlace[]
  onClosed: () => void
}

/** Which of the token's nodes: each network has one of its own. */
export function NodesSheet({ token, places, onClosed }: Props) {
  const { t } = useTranslation()
  const { format, unitOf } = useFormatAmount()
  const [openedId, setOpenedId] = useState<AssetId | null>(null)
  const nodeOf = (part: Token) => tokenSplitOf(part)?.node ?? '0'
  const nodes = largestFirst(
    places.map(place => ({ place, part: tokenAt(token, place) })),
    ({ part }) => nodeOf(part),
  )
  const opened = places.find(({ assetId }) => assetId === openedId)
  const nodeAmountOf = (part: Token) => `${format(nodeOf(part), part)} ${unitOf(part)}`

  return (
    <TotalSheet onClosed={onClosed}>
      <View className='gap-5'>
        <View className='flex-row items-center gap-3'>
          <UiDebossIcon icon={ServerIcon} />
          <View className='flex-1 gap-0.5'>
            <BottomSheet.Title>
              {t('On your nodes · {{amount}}', { amount: nodeAmountOf(token) })}
            </BottomSheet.Title>
            <BottomSheet.Description>
              {t('On-chain funds on your Lightning nodes. They are used to open channels.')}
            </BottomSheet.Description>
          </View>
        </View>
        <ListGroup className='bg-default'>
          {nodes.map(({ place, part }, index) => (
            <Fragment key={place.assetId}>
              {index > 0 && <Separator />}
              <UiListGroupPressableItem onPress={() => setOpenedId(place.assetId)}>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle numberOfLines={1}>
                    {t('{{network}} node', { network: place.scopedChain.chain.name })}
                  </ListGroup.ItemTitle>
                </ListGroup.ItemContent>
                <UiText variant='title-small' className='tabular-nums'>
                  {nodeAmountOf(part)}
                </UiText>
                <ListGroup.ItemSuffix />
              </UiListGroupPressableItem>
            </Fragment>
          ))}
        </ListGroup>
        {opened && <NodeSheet place={opened} namesNetwork onClosed={() => setOpenedId(null)} />}
      </View>
    </TotalSheet>
  )
}
