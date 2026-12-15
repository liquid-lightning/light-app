import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button, Chip, ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { CircleCheckIcon, KeyRoundIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletMutations, walletQueries } from '@/api/modules/wallet'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { SettingsRowsSkeleton } from '@/app-screens/app/screens/Settings/components/SettingsSkeleton'
import { listWallets } from '@/app-screens/app/screens/Settings/wallets'
import { emitter } from '@/core'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiText } from '@/ui/UiText'

const SWITCH_ACTION = 'switch'

/**
 * Every account of every wallet: open one's settings, or switch to it. With
 * more than one wallet, each wallet's accounts follow a header opening it.
 */
export function AccountsGroup() {
  const { t } = useTranslation()
  const accounts = useQuery(walletQueries.accounts())
  const selectAccount = useMutation(walletMutations.selectAccount())

  const switchTo = async (accountGroupId: AccountGroupId) => {
    try {
      await selectAccount.mutateAsync({ accountGroupId })
    } catch {
      void emitter.emit('error', { message: t("Couldn't switch the account. Try again.") })
    }
  }

  return (
    <SettingsGroup
      title={t('Accounts')}
      action={
        <Link href='/settings/add-account' asChild>
          <Button variant='ghost' size='sm'>
            {t('Add')}
          </Button>
        </Link>
      }
    >
      {(() => {
        const { data } = accounts

        if (!data && accounts.isPending) {
          return (
            <SkeletonGroup accessibilityLabel={t('Loading the accounts')}>
              <SettingsRowsSkeleton rows={2} leading='avatar' />
            </SkeletonGroup>
          )
        }

        if (!data) {
          return (
            <View className='items-center gap-3 px-4 py-6'>
              <UiText variant='body-medium' className='text-muted text-center'>
                {t("Couldn't load the accounts")}
              </UiText>
              <Button variant='secondary' size='sm' onPress={() => void accounts.refetch()}>
                {t('Try again')}
              </Button>
            </View>
          )
        }

        const wallets = listWallets(data)
        const hasWalletHeaders = wallets.length > 1

        return wallets.map((wallet, walletIndex) => (
          <Fragment key={wallet.walletId}>
            {hasWalletHeaders && walletIndex > 0 && <Separator />}
            {hasWalletHeaders && (
              <Link
                href={{
                  pathname: '/settings/wallet/[walletId]',
                  params: { walletId: wallet.walletId },
                }}
                asChild
              >
                <ListGroup.Item>
                  <ListGroup.ItemPrefix>
                    <UiLucideIcon as={KeyRoundIcon} size={20} className='text-warning' />
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle>
                      {t('Wallet {{number}}', { number: wallet.number })}
                    </ListGroup.ItemTitle>
                  </ListGroup.ItemContent>
                  {wallet.isImported && <Chip size='sm'>{t('Imported')}</Chip>}
                  <ListGroup.ItemSuffix />
                </ListGroup.Item>
              </Link>
            )}
            {wallet.accountGroups.map((group, groupIndex) => {
              const isSelected = group.id === data.selectedAccountGroupId
              // A wallet header already says it, so the row repeats it only without one.
              const isImported = !hasWalletHeaders && wallet.isImported
              const isFirstRow = !hasWalletHeaders && walletIndex === 0 && groupIndex === 0

              return (
                <Fragment key={group.id}>
                  {!isFirstRow && <Separator />}
                  <Link
                    href={{
                      pathname: '/settings/account/[accountGroupId]',
                      params: { accountGroupId: group.id },
                    }}
                    asChild
                  >
                    <ListGroup.Item
                      accessibilityLabel={t('Open {{name}} settings', { name: group.name })}
                      accessibilityHint={isImported ? t('Imported account') : undefined}
                      accessibilityState={{ selected: isSelected }}
                      // The nested "Switch" button is not reachable by a screen reader
                      // inside the row, so the row offers the same action.
                      accessibilityActions={
                        isSelected ? undefined : [{ name: SWITCH_ACTION, label: t('Switch') }]
                      }
                      onAccessibilityAction={event => {
                        if (event.nativeEvent.actionName === SWITCH_ACTION) void switchTo(group.id)
                      }}
                    >
                      <ListGroup.ItemPrefix>
                        <UiAvatarInitial size='sm' name={group.name} />
                      </ListGroup.ItemPrefix>
                      <ListGroup.ItemContent>
                        <ListGroup.ItemTitle numberOfLines={1}>{group.name}</ListGroup.ItemTitle>
                      </ListGroup.ItemContent>
                      <View className='flex-row items-center gap-2'>
                        {isImported && <Chip size='sm'>{t('Imported')}</Chip>}
                        {isSelected && (
                          <View accessible accessibilityLabel={t('Selected')}>
                            <UiLucideIcon as={CircleCheckIcon} size={18} className='text-success' />
                          </View>
                        )}
                        {!isSelected && (
                          <Button
                            variant='secondary'
                            size='sm'
                            isDisabled={selectAccount.isPending}
                            onPress={() => void switchTo(group.id)}
                          >
                            {t('Switch')}
                          </Button>
                        )}
                      </View>
                      <ListGroup.ItemSuffix />
                    </ListGroup.Item>
                  </Link>
                </Fragment>
              )
            })}
          </Fragment>
        ))
      })()}
    </SettingsGroup>
  )
}
