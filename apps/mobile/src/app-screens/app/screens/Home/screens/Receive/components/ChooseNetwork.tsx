import type { Holding, Msat } from '@repo/wallet-core'
import { type Href, Link } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { type LucideIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { displayAssetOf } from '@/app-screens/app/screens/Home/holdings'
import { familyUi } from '@/common/chain-families'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiPage } from '@/ui/UiPage'
import { UiText } from '@/ui/UiText'

type Props = {
  scopedChain: ScopedChain
  holding: Holding
  /** The most the asset's channels can take in; null without a channel that can. */
  canReceive: Msat | null
}

/** Over which network the asset comes in: the sender has to use the same one. */
export function ChooseNetwork({ scopedChain: { chain }, holding, canReceive }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const { assetId, symbol } = holding

  return (
    <UiPage className='gap-5'>
      <View className='gap-1.5'>
        <UiText variant='headline-small'>{t('Choose a network')}</UiText>
        <UiText variant='body-medium' className='text-muted'>
          {t('Use the same network as the sender.')}
        </UiText>
      </View>
      <ListGroup>
        <NetworkRow
          icon={familyUi(chain.family).Icon}
          title={chain.name}
          description={t('Receive to an address')}
          href={{ pathname: '/receive', params: { assetId, via: 'address' } }}
        />
        <Separator />
        {(() => {
          if (canReceive === null) {
            return (
              <NetworkRow
                icon={ZapIcon}
                title={t('Lightning')}
                description={t('Open a channel to receive {{symbol}} over Lightning', { symbol })}
                href={{
                  pathname: '/lightning/[chainId]/open-channel',
                  params: { chainId: chain.id, assetId },
                }}
              />
            )
          }

          return (
            <NetworkRow
              icon={ZapIcon}
              isActive
              title={t('Lightning')}
              description={t('Receive up to {{amount}} with an invoice', {
                amount: format(canReceive, displayAssetOf(holding)),
              })}
              href={{ pathname: '/receive', params: { assetId, via: 'lightning' } }}
            />
          )
        })()}
      </ListGroup>
    </UiPage>
  )
}

type RowProps = {
  icon: LucideIcon
  title: string
  description: string
  href: Href
  /** Lightning that can take the payment now. */
  isActive?: boolean
}

function NetworkRow({ icon, title, description, href, isActive = false }: RowProps) {
  return (
    <Link href={href} push asChild>
      <UiListGroupPressableItem role='link' accessibilityLabel={`${title}, ${description}`}>
        <ListGroup.ItemPrefix>
          <UiDebossIcon icon={icon} tone={isActive ? 'accent' : 'foreground'} isFilled={isActive} />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle>{title}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription>{description}</ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>
    </Link>
  )
}
