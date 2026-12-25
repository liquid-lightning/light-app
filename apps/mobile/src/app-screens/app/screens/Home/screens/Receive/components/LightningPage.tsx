import type { Holding, LightningInvoice, Msat } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button, Card } from 'heroui-native'
import { PlusIcon } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LightningOffCard } from '@/app-screens/app/components/LightningOffCard'
import { TurnOnLightningSheet } from '@/app-screens/app/components/TurnOnLightningSheet'
import type { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { displayAssetOf } from '@/app-screens/app/screens/Home/holdings'
import type { TokenPlace } from '@/app-screens/app/screens/Home/tokens'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { InvoiceForm } from './InvoiceForm'

type Props = {
  /** The page's way in and its network. */
  header: ReactNode
  place: TokenPlace
  symbol: string
  /** The most the token's channels can take in there; null without a channel that can. */
  canReceive: Msat | null
  /** The node there can have a channel in the token. */
  isSupported: boolean
  /** Whether Lightning is on there, or what its node supports, is still read. */
  isPending: boolean
  /** The network's Lightning, as `useLightning` tells it. */
  status: ReturnType<typeof useLightningChains>[number] | undefined
  onCreated: (invoice: LightningInvoice, holding: Holding) => void
}

/** Being paid over Lightning on a network: an invoice, or what it takes to have one. */
export function LightningPage({
  header,
  place,
  symbol,
  canReceive,
  isSupported,
  isPending,
  status,
  onCreated,
}: Props) {
  const { t } = useTranslation()
  const [isTurningOn, setIsTurningOn] = useState(false)
  const { chain, scope } = place.scopedChain

  if (canReceive !== null && status?.isEnabled && place.state === 'held') {
    const { holding } = place

    return (
      <InvoiceForm
        header={header}
        scope={scope}
        asset={displayAssetOf(holding)}
        canReceive={canReceive}
        onCreated={invoice => onCreated(invoice, holding)}
      />
    )
  }

  return (
    <UiPage className='gap-4'>
      {header}
      {(() => {
        if (isPending) {
          return (
            <UiSkeleton label={t('Loading')}>
              <UiSkeleton.Line className='w-1/2' />
              <UiSkeleton.Line className='w-2/3' />
            </UiSkeleton>
          )
        }

        if (status?.isEnabled && isSupported) {
          return (
            <Card className='gap-4'>
              <UiText variant='body-medium' className='text-muted'>
                {t('Open a channel to receive {{symbol}} over Lightning', { symbol })}
              </UiText>
              <Link
                href={{
                  pathname: '/lightning/[chainId]/open-channel',
                  params: { chainId: chain.id, assetId: place.assetId },
                }}
                asChild
              >
                <Button>
                  <UiLucideIcon as={PlusIcon} size={18} className='text-background' />
                  <Button.Label>{t('Open a channel')}</Button.Label>
                </Button>
              </Link>
            </Card>
          )
        }

        if (status?.isAvailable && !status.isEnabled) {
          return (
            <LightningOffCard
              title={t('Lightning is off on {{network}}', { network: chain.name })}
              symbol={symbol}
              onTurnOn={() => setIsTurningOn(true)}
            />
          )
        }

        return (
          <UiText variant='body-medium' className='text-muted text-center'>
            {t("{{symbol}} can't be received over Lightning on {{network}}.", {
              network: chain.name,
              symbol,
            })}
          </UiText>
        )
      })()}
      <TurnOnLightningSheet
        isOpen={isTurningOn}
        onOpenChange={setIsTurningOn}
        networks={[place.scopedChain]}
      />
    </UiPage>
  )
}
