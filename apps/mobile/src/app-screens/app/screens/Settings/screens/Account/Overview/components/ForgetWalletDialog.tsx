import type { WalletId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { emitter } from '@/core'

import { DangerConfirmDialog } from './DangerConfirmDialog'

type Props = {
  walletId: WalletId
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** Removes every account of a wallet and erases its recovery phrase from the device. */
export function ForgetWalletDialog({ walletId, isOpen, onOpenChange }: Props) {
  const { t } = useTranslation()
  const forgetWallet = useMutation(walletMutations.forgetWallet())

  // The core refuses only states this page never offers (an unknown wallet or
  // the last one), so its message is not product copy: the mutation cache
  // records the failure and the user gets a localized one.
  const forget = async () => {
    try {
      await forgetWallet.mutateAsync({ walletId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't forget the wallet. Try again.") })
      return
    }

    onOpenChange(false)
    router.dismissTo('/settings')
  }

  return (
    <DangerConfirmDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('Forget this wallet?')}
      description={t(
        'This removes every account in this wallet and erases its recovery phrase from this device. The funds stay on-chain, but only the recovery phrase can bring them back here, so keep a copy before continuing.',
      )}
      confirmLabel={t('Forget wallet')}
      pendingLabel={t('Forgetting…')}
      isPending={forgetWallet.isPending}
      onConfirm={() => void forget()}
    />
  )
}
