import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { Button, Menu, type MenuKey, Separator } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, View } from 'react-native'

import { useWalletSelection, walletMutations } from '@/api/modules/wallet'
import { RenameAccountDialog } from '@/app-screens/app/components/RenameAccountDialog'
import { emitter } from '@/core'
import UiAvatarInitial from '@/ui/UiAvatar/initial'

import { TestnetLink } from './TestnetLink'

/**
 * Home's header, left side: the accounts to switch between and the selected
 * one's rename, and on the test networks the mark that says so. iOS builds the
 * menu natively; Android's header menus need image icons the app does not
 * ship, so there the app draws its own.
 */
export function AccountSwitcher() {
  const { t } = useTranslation()
  const { accountGroup, accountGroups, isTest } = useWalletSelection()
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

  const selectKeys = (keys: Set<MenuKey>) => {
    const group = accountGroups.find(candidate => keys.has(candidate.id))
    if (group) void select(group.id)
  }

  return (
    <>
      {(() => {
        // The toolbar reads its menus and actions as data: they stay its direct children.
        if (Platform.OS === 'ios') {
          return (
            <Stack.Toolbar placement='left'>
              <Stack.Toolbar.Menu
                accessibilityLabel={t('Account')}
                title={t('Accounts')}
                disabled={selectAccount.isPending}
              >
                <Stack.Toolbar.Label>{accountGroup.name}</Stack.Toolbar.Label>
                {accountGroups.map(group => (
                  <Stack.Toolbar.MenuAction
                    key={group.id}
                    isOn={group.id === accountGroup.id}
                    onPress={() => void select(group.id)}
                  >
                    {group.name}
                  </Stack.Toolbar.MenuAction>
                ))}
                <Stack.Toolbar.Menu inline>
                  <Stack.Toolbar.MenuAction icon='pencil' onPress={() => setIsRenaming(true)}>
                    {t('Rename account')}
                  </Stack.Toolbar.MenuAction>
                </Stack.Toolbar.Menu>
              </Stack.Toolbar.Menu>
              {isTest && (
                <Stack.Toolbar.View hidesSharedBackground>
                  <TestnetLink />
                </Stack.Toolbar.View>
              )}
            </Stack.Toolbar>
          )
        }

        return (
          <Stack.Toolbar placement='left' asChild>
            <View className='flex-row items-center gap-2'>
              {/* A sheet, like the iOS menu, opens from the header without anchoring to it. */}
              <Menu presentation='bottom-sheet'>
                <Menu.Trigger asChild>
                  <Button
                    variant='ghost'
                    size='sm'
                    isDisabled={selectAccount.isPending}
                    accessibilityLabel={t('Account')}
                    accessibilityValue={{ text: accountGroup.name }}
                  >
                    <UiAvatarInitial size='sm' name={accountGroup.name} />
                    <Button.Label numberOfLines={1}>{accountGroup.name}</Button.Label>
                  </Button>
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Overlay />
                  <Menu.Content presentation='bottom-sheet'>
                    <Menu.Label>{t('Accounts')}</Menu.Label>
                    <Menu.Group
                      selectionMode='single'
                      selectedKeys={[accountGroup.id]}
                      onSelectionChange={selectKeys}
                      disallowEmptySelection
                    >
                      {accountGroups.map(group => (
                        <Menu.Item key={group.id} id={group.id}>
                          <UiAvatarInitial size='sm' name={group.name} />
                          <Menu.ItemTitle>{group.name}</Menu.ItemTitle>
                          <Menu.ItemIndicator />
                        </Menu.Item>
                      ))}
                    </Menu.Group>
                    <Separator className='mx-2 my-2' />
                    <Menu.Group>
                      <Menu.Item onPress={() => setIsRenaming(true)}>
                        <Menu.ItemTitle>{t('Rename account')}</Menu.ItemTitle>
                      </Menu.Item>
                    </Menu.Group>
                  </Menu.Content>
                </Menu.Portal>
              </Menu>
              {isTest && <TestnetLink />}
            </View>
          </Stack.Toolbar>
        )
      })()}
      <RenameAccountDialog
        accountGroupId={accountGroup.id}
        name={accountGroup.name}
        isOpen={isRenaming}
        onOpenChange={setIsRenaming}
      />
    </>
  )
}
