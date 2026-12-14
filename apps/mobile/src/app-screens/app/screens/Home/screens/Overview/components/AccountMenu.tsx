import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Button, Menu } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { RenameAccountDialog } from '@/app-screens/app/components/RenameAccountDialog'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { emitter } from '@/core'
import UiAvatarInitial from '@/ui/UiAvatar/initial'

export function AccountMenu() {
  const { t } = useTranslation()
  const { accountGroup, accountGroups } = useHome()
  const selectAccount = useMutation(walletMutations.selectAccount())
  const [isRenaming, setIsRenaming] = useState(false)

  const select = async (accountGroupId: AccountGroupId) => {
    if (accountGroupId === accountGroup.id) return

    try {
      await selectAccount.mutateAsync({ accountGroupId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't switch the account. Try again.") })
    }
  }

  return (
    <>
      <Menu>
        <Menu.Trigger asChild>
          <Button variant='ghost' size='sm' isDisabled={selectAccount.isPending}>
            <UiAvatarInitial size='sm' name={accountGroup.name} />
            <Button.Label numberOfLines={1}>{accountGroup.name}</Button.Label>
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Overlay />
          <Menu.Content presentation='popover'>
            <Menu.Label>{t('Accounts')}</Menu.Label>
            {accountGroups.map(group => (
              <Menu.Item key={group.id} onPress={() => void select(group.id)}>
                <UiAvatarInitial size='sm' name={group.name} />
                <Menu.ItemTitle>{group.name}</Menu.ItemTitle>
                {group.id === accountGroup.id && <Menu.ItemIndicator />}
              </Menu.Item>
            ))}
            <Menu.Item onPress={() => setIsRenaming(true)}>
              <Menu.ItemTitle>{t('Rename account')}</Menu.ItemTitle>
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu>
      <RenameAccountDialog
        accountGroupId={accountGroup.id}
        name={accountGroup.name}
        isOpen={isRenaming}
        onOpenChange={setIsRenaming}
      />
    </>
  )
}
