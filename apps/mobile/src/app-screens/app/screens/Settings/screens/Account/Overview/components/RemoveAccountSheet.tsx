import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { DangerConfirmSheet } from '@/common/DangerConfirmSheet'
import { emitter } from '@/core'

type Props = {
  accountGroupId: AccountGroupId
  name: string
  /**
   * Whether it has Lightning on some network, whose balance its recovery phrase alone may not
   * restore: undefined until every network has said.
   */
  hasLightning: boolean | undefined
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** Around the removal: the page stays blank for an account it is about to leave. */
  onRemovingChange: (isRemoving: boolean) => void
}

/** Removes one account from a recovery phrase that keeps other accounts. */
export function RemoveAccountSheet({
  accountGroupId,
  name,
  hasLightning,
  isOpen,
  onOpenChange,
  onRemovingChange,
}: Props) {
  const { t } = useTranslation()
  const removeAccount = useMutation(walletMutations.removeAccount())

  // The core refuses only states this page never offers (an unknown account or
  // a phrase's last one), so its message is not product copy: the mutation
  // cache records the failure and the user gets a localized one.
  const remove = async () => {
    onRemovingChange(true)

    try {
      await removeAccount.mutateAsync({ accountGroupId })
    } catch {
      onRemovingChange(false)
      void emitter.emit('error', { message: t("Couldn't remove the account. Try again.") })
      return
    }

    router.back()
  }

  const warning = (() => {
    if (hasLightning === false) return undefined

    if (hasLightning) {
      return t('{{name}} uses Lightning. You may not be able to restore its Lightning balance.', {
        name,
      })
    }

    return t('If {{name}} uses Lightning, you may not be able to restore its Lightning balance.', {
      name,
    })
  })()

  return (
    <DangerConfirmSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('Remove {{name}}?', { name })}
      description={t(
        'This removes the account from this device. You will need its recovery phrase to restore it.',
      )}
      warning={warning}
      confirmLabel={t('Remove')}
      pendingLabel={t('Removing…')}
      isPending={removeAccount.isPending}
      onConfirm={() => void remove()}
    />
  )
}
