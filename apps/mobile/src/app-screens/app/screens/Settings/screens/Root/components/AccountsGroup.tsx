import type { AccountGroupId } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Button, Chip, ListGroup, Separator } from 'heroui-native'
import { CircleCheckIcon, KeyRoundIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletMutations, walletQueries } from '@/api/modules/wallet'
import { listWallets } from '@/app-screens/app/screens/Settings/wallets'
import { emitter } from '@/core'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSection from '@/ui/UiListGroup/section'
import { UiSkeleton } from '@/ui/UiSkeleton'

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
    <UiListGroupSection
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
            <UiSkeleton label={t('Loading the accounts')} className='gap-0'>
              <UiSkeleton.Rows rows={2} prefix='avatar' suffixLines={0} hasSeparators />
            </UiSkeleton>
          )
        }

        if (!data) {
          return (
            <UiEmptyError
              title={t("Couldn't load the accounts")}
              onRetry={() => void accounts.refetch()}
              isRetrying={accounts.isFetching}
            />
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
                <UiListGroupPressableItem>
                  <ListGroup.ItemPrefix>
                    <UiLucideIcon as={KeyRoundIcon} size={20} className='text-warning' />
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle>
                      {t('Wallet {{number}}', { number: wallet.number })}
                    </ListGroup.ItemTitle>
                  </ListGroup.ItemContent>
                  {wallet.isImported && (
                    <Chip size='sm' variant='soft' color='default'>
                      {t('Imported')}
                    </Chip>
                  )}
                  <ListGroup.ItemSuffix />
                </UiListGroupPressableItem>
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
                    <UiListGroupPressableItem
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
                        {isImported && (
                          <Chip size='sm' variant='soft' color='default'>
                            {t('Imported')}
                          </Chip>
                        )}
                        {(() => {
                          if (isSelected) {
                            return (
                              <View accessible accessibilityLabel={t('Selected')}>
                                <UiLucideIcon
                                  as={CircleCheckIcon}
                                  size={18}
                                  className='text-success'
                                />
                              </View>
                            )
                          }

                          return (
                            <Button
                              variant='secondary'
                              size='sm'
                              isDisabled={selectAccount.isPending}
                              onPress={() => void switchTo(group.id)}
                            >
                              {t('Switch')}
                            </Button>
                          )
                        })()}
                      </View>
                      <ListGroup.ItemSuffix />
                    </UiListGroupPressableItem>
                  </Link>
                </Fragment>
              )
            })}
          </Fragment>
        ))
      })()}
    </UiListGroupSection>
  )
}
