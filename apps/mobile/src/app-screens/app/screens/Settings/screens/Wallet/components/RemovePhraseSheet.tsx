import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { useConfirmLocalAuth } from '@/app-screens/app/hooks/use-confirm-local-auth'
import { useAccountsLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { DangerConfirmSheet } from '@/common/DangerConfirmSheet'
import type { WalletEntry } from '@/common/wallets'
import { emitter } from '@/core'

type Props = {
  wallet: WalletEntry
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** Around the removal: the page stays blank for a phrase it is about to leave. */
  onRemovingChange: (isRemoving: boolean) => void
}

/**
 * Erases a recovery phrase and every account derived from it from the device, which keeps other
 * phrases: the consequence first, then the passcode.
 */
export function RemovePhraseSheet({ wallet, isOpen, onOpenChange, onRemovingChange }: Props) {
  const { t } = useTranslation()
  const { confirm, element } = useConfirmLocalAuth()
  const forgetWallet = useMutation(walletMutations.forgetWallet())
  const { accountGroups, number, walletId } = wallet
  const lightning = useAccountsLightningChains(accountGroups.map(group => group.id))
  const withLightning = accountGroups.filter(group =>
    lightning.some(
      ({ isEnabled, scopedChain }) => isEnabled && scopedChain.scope.accountGroupId === group.id,
    ),
  )
  const [first, second] = accountGroups
  const name = t('Phrase {{number}}', { number })

  // The core refuses only states this page never offers (an unknown wallet or
  // the last one), so its message is not product copy: the mutation cache
  // records the failure and the user gets a localized one.
  const remove = async () => {
    if (!(await confirm(t('Remove phrase')))) return

    onRemovingChange(true)

    try {
      await forgetWallet.mutateAsync({ walletId })
    } catch {
      onRemovingChange(false)
      void emitter.emit('error', { message: t("Couldn't remove the wallet. Try again.") })
      return
    }

    router.dismissTo('/settings')
  }

  const description = (() => {
    if (accountGroups.length > 2) {
      return t(
        'This removes {{count}} accounts from this device. You will need the phrase to restore them.',
        { count: accountGroups.length },
      )
    }

    if (first && second) {
      return t(
        'This removes {{first}} and {{second}} from this device. You will need the phrase to restore them.',
        { first: first.name, second: second.name },
      )
    }

    return t('This removes {{account}} from this device. You will need the phrase to restore it.', {
      account: first?.name,
    })
  })()

  const warning = (() => {
    const [one] = withLightning

    if (withLightning.length > 1) {
      return t(
        '{{count}} accounts use Lightning. You may not be able to restore their Lightning balance.',
        { count: withLightning.length },
      )
    }

    if (one) {
      return t('{{name}} uses Lightning. You may not be able to restore its Lightning balance.', {
        name: one.name,
      })
    }

    // Some network has not said yet, or could not.
    if (lightning.some(chain => chain.isPending || chain.error)) {
      return t(
        'If an account uses Lightning, you may not be able to restore its Lightning balance.',
      )
    }

    return undefined
  })()

  return (
    <>
      <DangerConfirmSheet
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        title={t('Remove {{name}}?', { name })}
        description={description}
        warning={warning}
        confirmLabel={t('Remove')}
        pendingLabel={t('Removing…')}
        isPending={forgetWallet.isPending}
        onConfirm={() => void remove()}
      />
      {element}
    </>
  )
}
