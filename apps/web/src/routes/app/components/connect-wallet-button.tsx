import { WalletModalClosedError } from '@repo/web3'
import { useSnapshot } from '@repo/web3/react'
import type { ComponentProps } from 'react'

import { showError } from '@/core/errors/feedback'
import { reportError } from '@/core/errors/report'
import { liquidWallet } from '@/core/web3'
import { useTranslate } from '@/localization/utils'
import { UiButton } from '@/ui/UiButton/base'
import { UiSpinner } from '@/ui/UiSpinner/base'

/**
 * Stands in for an action that needs a Liquid wallet. Busy while the wallet
 * restores a previous session or a connection is in progress.
 */
export function ConnectWalletButton(
  props: Omit<ComponentProps<typeof UiButton>, 'onClick' | 'disabled'>,
) {
  const wallet = useSnapshot(liquidWallet)
  const { translate } = useTranslate()

  const isBusy = wallet.status !== 'disconnected'

  const handleConnect = async () => {
    try {
      await liquidWallet.connect()
    } catch (error) {
      if (error instanceof WalletModalClosedError) return
      reportError(error, { module: 'wallet' })
      showError(translate('Unable to connect the wallet.'))
    }
  }

  return (
    <UiButton {...props} disabled={isBusy} onClick={() => void handleConnect()}>
      {isBusy && <UiSpinner />}
      {translate('Connect wallet')}
    </UiButton>
  )
}
