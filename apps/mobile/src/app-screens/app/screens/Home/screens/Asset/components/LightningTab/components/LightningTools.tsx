import type { ChainId } from '@repo/wallet-core'
import { useQueries } from '@tanstack/react-query'
import { type Href, Link, router } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { DropletIcon, type LucideIcon, ReceiptTextIcon, ShieldIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { CustodySheet } from '@/app-screens/app/components/CustodySheet'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import type { PlaceLightning } from '@/app-screens/app/screens/Home/components/LightningStates'
import { NetworkSearchSheet } from '@/app-screens/app/screens/Home/components/NetworkSearchSheet'
import type { HeldPlace } from '@/app-screens/app/screens/Home/tokens'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import { UiText } from '@/ui/UiText'

type Props = {
  /** The networks where Lightning takes part in the token; never none. */
  states: readonly PlaceLightning[]
}

const paramsOf = ({ assetId, scopedChain }: HeldPlace) => ({
  chainId: scopedChain.chain.id,
  assetId,
})

/** What else the asset's Lightning has: its invoices, test coins, and who holds the money. */
export function LightningTools({ states }: Props) {
  const { t } = useTranslation()
  const gates = useLightningChains()
  const invoices = useQueries({
    queries: states.map(({ place, isRunning }) => ({
      ...lightningQueries.invoices(place.scopedChain.scope),
      enabled: isRunning,
    })),
  })
  // Each network's node keeps invoices of its own.
  const waitingOf = ({ place }: PlaceLightning, index: number) =>
    (invoices[index]?.data ?? []).filter(
      ({ assetId, status }) => assetId === place.assetId && status === 'unpaid',
    ).length
  const waiting = states.reduce((sum, state, index) => sum + waitingOf(state, index), 0)
  const waitingText = (count: number) =>
    count > 0 ? t('{{count}} waiting to be paid', { count }) : t('None waiting')
  const [isCustodyOpen, setIsCustodyOpen] = useState(false)
  const [isPickingNetwork, setIsPickingNetwork] = useState(false)
  const [first, ...others] = states
  // A test coin is a token of its one network.
  const faucet = states.find(({ place }) =>
    gates.some(
      ({ isTestNetwork, scopedChain }) =>
        isTestNetwork && scopedChain.chain.id === place.scopedChain.chain.id,
    ),
  )?.place

  const openInvoices = (chainId: ChainId) => {
    const place = states.find(state => state.place.scopedChain.chain.id === chainId)?.place

    if (place) router.push({ pathname: '/lightning/[chainId]/invoices', params: paramsOf(place) })
  }

  if (!first) return null

  return (
    <View className='gap-3'>
      <ListGroup>
        <ToolRow
          icon={ReceiptTextIcon}
          title={t('Invoices')}
          description={waitingText(waiting)}
          {...(others.length === 0
            ? {
                href: {
                  pathname: '/lightning/[chainId]/invoices',
                  params: paramsOf(first.place),
                },
              }
            : { onPress: () => setIsPickingNetwork(true) })}
        />
        {faucet && (
          <>
            <Separator />
            <ToolRow
              icon={DropletIcon}
              title={t('Faucet')}
              description={t('Test {{symbol}} on {{network}}', {
                network: faucet.scopedChain.chain.name,
                symbol: faucet.holding.symbol,
              })}
              href={{
                pathname: '/lightning/[chainId]/faucet',
                params: paramsOf(faucet),
              }}
            />
          </>
        )}
      </ListGroup>
      <View className='flex-row gap-2 px-1'>
        <UiLucideIcon as={ShieldIcon} size={16} className='text-muted mt-0.5' />
        <UiText variant='body-small' className='text-muted flex-1'>
          {t('The service holds your Lightning balance. Its operator can spend it.')}{' '}
          <UiText
            variant='body-small'
            className='text-foreground font-medium'
            role='button'
            onPress={() => setIsCustodyOpen(true)}
          >
            {t('Custody')}
          </UiText>
        </UiText>
      </View>
      <CustodySheet isOpen={isCustodyOpen} onOpenChange={setIsCustodyOpen} />
      {isPickingNetwork && (
        <NetworkSearchSheet
          title={t('Invoices')}
          networks={states.map((state, index) => ({
            chain: state.place.scopedChain.chain,
            note: waitingText(waitingOf(state, index)),
          }))}
          onPick={openInvoices}
          onClosed={() => setIsPickingNetwork(false)}
        />
      )}
    </View>
  )
}

function ToolRow({
  icon,
  title,
  description,
  href,
  onPress,
}: {
  icon: LucideIcon
  title: string
  description: string
} & ({ href: Href; onPress?: never } | { href?: never; onPress: () => void })) {
  const row = (
    <UiListGroupPressableItem onPress={onPress}>
      <ListGroup.ItemPrefix>
        <UiDebossIcon icon={icon} size='sm' />
      </ListGroup.ItemPrefix>
      <ListGroup.ItemContent>
        <ListGroup.ItemTitle>{title}</ListGroup.ItemTitle>
        <ListGroup.ItemDescription numberOfLines={1}>{description}</ListGroup.ItemDescription>
      </ListGroup.ItemContent>
      <ListGroup.ItemSuffix />
    </UiListGroupPressableItem>
  )

  if (href === undefined) return row

  return (
    <Link href={href} asChild>
      {row}
    </Link>
  )
}
