import { useSnapshot } from '@repo/web3/react'

import { liquidWallet } from '@/core/web3'
import { useLiquidNetwork } from '@/core/web3/use-liquid-network'
import { useTranslate } from '@/localization/utils'
import { ConnectWalletButton } from '@/routes/app/components/connect-wallet-button'
import { UiButton } from '@/ui/UiButton/base'
import {
  UiEmpty,
  UiEmptyContent,
  UiEmptyDescription,
  UiEmptyHeader,
  UiEmptyTitle,
} from '@/ui/UiEmpty/base'

/** The connected Liquid wallet, or the button that connects one. */
export default function HomePage() {
  const { translate } = useTranslate()
  const wallet = useSnapshot(liquidWallet)
  const network = useLiquidNetwork()

  if (wallet.status !== 'connected') {
    return (
      <UiEmpty className='size-full'>
        <UiEmptyHeader>
          <UiEmptyTitle>{translate('Connect a wallet')}</UiEmptyTitle>
          <UiEmptyDescription>{translate('Connect a Liquid wallet to start.')}</UiEmptyDescription>
        </UiEmptyHeader>
        <UiEmptyContent>
          <ConnectWalletButton />
        </UiEmptyContent>
      </UiEmpty>
    )
  }

  return (
    <UiEmpty className='size-full'>
      <UiEmptyHeader>
        <UiEmptyTitle>{translate('Wallet connected')}</UiEmptyTitle>
        <UiEmptyDescription className='break-all'>
          {translate('{{account}} on {{network}}', {
            account: wallet.address,
            network: network.name,
          })}
        </UiEmptyDescription>
      </UiEmptyHeader>
      <UiEmptyContent>
        <UiButton variant='outline' onClick={() => void liquidWallet.disconnect()}>
          {translate('Disconnect')}
        </UiButton>
      </UiEmptyContent>
    </UiEmpty>
  )
}
