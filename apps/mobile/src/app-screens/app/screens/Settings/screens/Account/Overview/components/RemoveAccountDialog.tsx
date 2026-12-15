import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { DangerConfirmDialog } from '@/app-screens/app/screens/Settings/components/DangerConfirmDialog'
import { usePopHomeToRoot } from '@/app-screens/app/screens/Settings/hooks/use-pop-home-to-root'
import { emitter } from '@/core'

type Props = {
  accountGroupId: AccountGroupId
  name: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** Removes one account from a wallet that keeps other accounts. */
export function RemoveAccountDialog({ accountGroupId, name, isOpen, onOpenChange }: Props) {
  const { t } = useTranslation()
  const removeAccount = useMutation(walletMutations.removeAccount())
  const popHomeToRoot = usePopHomeToRoot()

  // The core refuses only states this page never offers (an unknown account or
  // a wallet's last one), so its message is not product copy: the mutation
  // cache records the failure and the user gets a localized one.
  const remove = async () => {
    try {
      await removeAccount.mutateAsync({ accountGroupId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't remove the account. Try again.") })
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
      title={t('Remove account?')}
      description={t(
        'This removes "{{accountName}}" from this wallet. Its funds stay recoverable from the wallet\'s recovery phrase.',
        { accountName: name },
      )}
      confirmLabel={t('Remove')}
      pendingLabel={t('Removing…')}
      isPending={removeAccount.isPending}
      onConfirm={() => void remove()}
    />
  )
}
