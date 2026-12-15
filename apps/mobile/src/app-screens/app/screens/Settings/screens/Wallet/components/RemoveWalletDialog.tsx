import type { WalletId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { DangerConfirmDialog } from '@/app-screens/app/screens/Settings/components/DangerConfirmDialog'
import { usePopHomeToRoot } from '@/app-screens/app/screens/Settings/hooks/use-pop-home-to-root'
import { emitter } from '@/core'

type Props = {
  walletId: WalletId
  /** The device's only wallet: removing it is the full reset. */
  isLastWallet: boolean
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/**
 * Erases a wallet's recovery phrase and every account derived from it from the
 * device. The last wallet goes with everything else on the device: the reset,
 * after which the root guard returns to onboarding.
 */
export function RemoveWalletDialog({ walletId, isLastWallet, isOpen, onOpenChange }: Props) {
  const { t } = useTranslation()
  const forgetWallet = useMutation(walletMutations.forgetWallet())
  const resetWallet = useMutation(walletMutations.resetWallet())
  const popHomeToRoot = usePopHomeToRoot()

  // The core refuses only states this page never offers (an unknown wallet or
  // the last one), so its message is not product copy: the mutation cache
  // records the failure and the user gets a localized one.
  const remove = async () => {
    try {
      if (isLastWallet) {
        await resetWallet.mutateAsync()
        return
      }

      await forgetWallet.mutateAsync({ walletId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't remove the wallet. Try again.") })
      return
    }

    onOpenChange(false)
    popHomeToRoot()
    router.dismissTo('/settings')
  }

  return (
    <DangerConfirmDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('Remove this wallet?')}
      description={
        isLastWallet
          ? t(
              'This is the only wallet on this device. Removing it erases everything on this device and returns to the start. The funds stay on-chain; keep its recovery phrase to bring them back.',
            )
          : t(
              'This removes the wallet and all its accounts from this device. The funds stay on-chain, but only its recovery phrase can bring them back, so keep a copy before continuing.',
            )
      }
      confirmLabel={t('Remove')}
      pendingLabel={t('Removing…')}
      isPending={forgetWallet.isPending || resetWallet.isPending}
      onConfirm={() => void remove()}
    />
  )
}
