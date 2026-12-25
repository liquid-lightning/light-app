import type { ChainId } from '@repo/wallet-core'
import * as Slot from '@rn-primitives/slot'
import { type Href, Link, router } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { useLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import {
  type NetworkOption,
  NetworkSearchSheet,
} from '@/app-screens/app/screens/Home/components/NetworkSearchSheet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { useFormatAmount } from '@/app-screens/app/screens/Home/hooks/use-format-amount'
import {
  byAmount,
  type HeldPlace,
  heldPlacesOf,
  type Token,
} from '@/app-screens/app/screens/Home/tokens'

type Props = {
  token: Token
  onTurnOnLightning: (network: ScopedChain) => void
  /** The button. */
  children: ReactNode
}

const hrefOf = ({ assetId, scopedChain }: HeldPlace): Href => ({
  pathname: '/lightning/[chainId]/open-channel',
  params: { chainId: scopedChain.chain.id, assetId },
})

/**
 * The way to a new channel. A channel is on one network: with several that could have one the
 * button lists them, and picking one whose Lightning is off offers to turn it on first.
 */
export function OpenChannel({ token, onTurnOnLightning, children }: Props) {
  const { t } = useTranslation()
  const { format, unitOf } = useFormatAmount()
  const [isOpen, setIsOpen] = useState(false)
  const gates = useLightningChains()
  const gateOf = (place: HeldPlace) =>
    gates.find(({ scopedChain }) => scopedChain.chain.id === place.scopedChain.chain.id)
  const places = byAmount(token, heldPlacesOf(token)).filter(place => gateOf(place)?.isAvailable)
  const [only, ...others] = places

  if (only && others.length === 0) {
    return (
      <Link href={hrefOf(only)} asChild>
        {children}
      </Link>
    )
  }

  const optionOf = (place: HeldPlace): NetworkOption => ({
    chain: place.scopedChain.chain,
    // Only what is in the wallet, or already on the node, can go into a channel.
    amount: `${format(positionOf(place.holding, 'onchain')?.amount ?? '0', place.holding)} ${unitOf(token)}`,
    ...(!gateOf(place)?.isEnabled && { note: t('Lightning is off') }),
  })

  const pick = (chainId: ChainId) => {
    const place = places.find(({ scopedChain }) => scopedChain.chain.id === chainId)

    if (!place) return
    if (gateOf(place)?.isEnabled) router.push(hrefOf(place))
    else onTurnOnLightning(place.scopedChain)
  }

  return (
    <>
      <Slot.Pressable onPress={() => setIsOpen(true)}>{children}</Slot.Pressable>
      {isOpen && (
        <NetworkSearchSheet
          title={t('Open a channel on')}
          networks={places.map(optionOf)}
          onPick={pick}
          onClosed={() => setIsOpen(false)}
        />
      )}
    </>
  )
}
