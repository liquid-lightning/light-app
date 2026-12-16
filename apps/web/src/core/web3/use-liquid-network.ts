import { useSnapshot } from '@repo/web3/react'

import { liquidWallet } from '@/core/web3'
import { liquidNetworks } from '@/core/web3/networks'

/** The connected wallet's Liquid network, or the default network until a wallet connects. */
export function useLiquidNetwork() {
  const { chainId } = useSnapshot(liquidWallet)

  return (
    liquidNetworks.find(item => item.id.toString() === chainId?.toString()) ?? liquidNetworks[0]
  )
}
