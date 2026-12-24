import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { Button, Menu, type MenuKey, Separator } from 'heroui-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native'

import { useWalletSelection, walletMutations, walletQueries } from '@/api/modules/wallet'
import { RenameAccountSheet } from '@/app-screens/app/components/RenameAccountSheet'
import { AccountAvatar } from '@/common/AccountAvatar'
import { listWallets, type WalletEntry } from '@/common/wallets'
import { emitter } from '@/core'

import { TestnetLink } from './TestnetLink'

// Android's menu scrolls once it is taller than this share of the screen, as iOS's does itself.
const MAX_MENU_SHARE = 0.7

/**
 * Home's header, left side: the accounts to switch between, by recovery
 * phrase when there are several, and the selected one's rename, and on the test networks the mark that says so. iOS builds the
 * menu natively; Android's header menus need image icons the app does not
 * ship, so there the app draws its own.
 */
export function AccountSwitcher() {
  const { t } = useTranslation()
  const { height } = useWindowDimensions()
  const { accountGroup, accountGroups, isTest } = useWalletSelection()
  const accounts = useQuery(walletQueries.accounts()).data
  const wallets = accounts ? listWallets(accounts) : []
  const titleOf = ({ number }: WalletEntry) =>
    wallets.length > 1 ? t('Phrase {{number}}', { number }) : t('Accounts')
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
                disabled={selectAccount.isPending}
              >
                <Stack.Toolbar.Label>{accountGroup.name}</Stack.Toolbar.Label>
                {wallets.map(wallet => (
                  <Stack.Toolbar.Menu key={wallet.walletId} inline title={titleOf(wallet)}>
                    {wallet.accountGroups.map(group => (
                      <Stack.Toolbar.MenuAction
                        key={group.id}
                        isOn={group.id === accountGroup.id}
                        onPress={() => void select(group.id)}
                      >
                        {group.name}
                      </Stack.Toolbar.MenuAction>
                    ))}
                  </Stack.Toolbar.Menu>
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
                    <AccountAvatar account={accountGroup} />
                    <Button.Label numberOfLines={1}>{accountGroup.name}</Button.Label>
                  </Button>
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Overlay />
                  <Menu.Content presentation='bottom-sheet'>
                    <ScrollView nestedScrollEnabled style={{ maxHeight: height * MAX_MENU_SHARE }}>
                      {wallets.map(wallet => (
                        <Fragment key={wallet.walletId}>
                          <Menu.Label>{titleOf(wallet)}</Menu.Label>
                          <Menu.Group
                            selectionMode='single'
                            selectedKeys={[accountGroup.id]}
                            onSelectionChange={selectKeys}
                            disallowEmptySelection
                          >
                            {wallet.accountGroups.map(group => (
                              <Menu.Item key={group.id} id={group.id}>
                                <AccountAvatar account={group} />
                                <Menu.ItemTitle>{group.name}</Menu.ItemTitle>
                                <Menu.ItemIndicator />
                              </Menu.Item>
                            ))}
                          </Menu.Group>
                          <Separator className='mx-2 my-2' />
                        </Fragment>
                      ))}
                      <Menu.Group>
                        <Menu.Item onPress={() => setIsRenaming(true)}>
                          <Menu.ItemTitle>{t('Rename account')}</Menu.ItemTitle>
                        </Menu.Item>
                      </Menu.Group>
                    </ScrollView>
                  </Menu.Content>
                </Menu.Portal>
              </Menu>
              {isTest && <TestnetLink />}
            </View>
          </Stack.Toolbar>
        )
      })()}
      <RenameAccountSheet
        accountGroupId={accountGroup.id}
        name={accountGroup.name}
        isOpen={isRenaming}
        onOpenChange={setIsRenaming}
      />
    </>
  )
}
