import type { AccountGroupId } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Chip, ListGroup, Separator } from 'heroui-native'
import { ChevronDownIcon, ChevronUpIcon, KeyRoundIcon, PlusIcon } from 'lucide-react-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { AccountRow } from '@/app-screens/app/screens/Settings/components/AccountRow'
import { AccountAvatar } from '@/common/AccountAvatar'
import type { WalletEntry } from '@/common/wallets'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

// A closed card shows the first few accounts' pictures, over one another.
const PILE_SIZE = 3

type Props = {
  wallet: WalletEntry
  selectedAccountGroupId: AccountGroupId
  /** With several phrases each folds; the only one has nothing to fold for. */
  isCollapsible: boolean
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** Adds an account from this phrase. */
  onAdd: () => void
}

/** One recovery phrase: its accounts, the phrase itself, and one more account from it. */
export function PhraseCard({
  wallet,
  selectedAccountGroupId,
  isCollapsible,
  isOpen,
  onOpenChange,
  onAdd,
}: Props) {
  const { t } = useTranslation()
  const { accountGroups, isImported } = wallet
  // The only phrase needs no name, unless there is something to say of it.
  const hasHeader = isCollapsible || isImported

  const title = (
    <View className='flex-row items-center gap-2'>
      <ListGroup.ItemTitle>{t('Phrase {{number}}', { number: wallet.number })}</ListGroup.ItemTitle>
      {isOpen && isImported && (
        <Chip size='sm' variant='soft' color='default' className='self-center'>
          {t('Imported')}
        </Chip>
      )}
    </View>
  )

  return (
    <ListGroup>
      {hasHeader && !isCollapsible && (
        <ListGroup.Item>
          <ListGroup.ItemContent>{title}</ListGroup.ItemContent>
        </ListGroup.Item>
      )}
      {isCollapsible && (
        <UiListGroupPressableItem
          accessibilityState={{ expanded: isOpen }}
          onPress={() => onOpenChange(!isOpen)}
        >
          <ListGroup.ItemContent>
            {title}
            {!isOpen && (
              <ListGroup.ItemDescription numberOfLines={1}>
                {accountGroups.map(group => group.name).join(', ')}
              </ListGroup.ItemDescription>
            )}
          </ListGroup.ItemContent>
          {!isOpen && (
            <View className='flex-row'>
              {accountGroups.slice(0, PILE_SIZE).map((group, index) => (
                <View
                  key={group.id}
                  className='border-surface rounded-full border-2'
                  style={{ marginLeft: index === 0 ? 0 : -10 }}
                >
                  <AccountAvatar account={group} size={24} />
                </View>
              ))}
            </View>
          )}
          <ListGroup.ItemSuffix>
            <UiLucideIcon
              as={isOpen ? ChevronUpIcon : ChevronDownIcon}
              size={18}
              className='text-muted'
            />
          </ListGroup.ItemSuffix>
        </UiListGroupPressableItem>
      )}

      {isOpen && (
        <>
          {accountGroups.map((group, index) => (
            <Fragment key={group.id}>
              {(hasHeader || index > 0) && <Separator />}
              <AccountRow account={group} isCurrent={group.id === selectedAccountGroupId} />
            </Fragment>
          ))}
          <Separator />
          <View className='flex-row'>
            <View className='flex-1'>
              <Link
                href={{
                  pathname: '/settings/wallet/[walletId]',
                  params: { walletId: wallet.walletId },
                }}
                asChild
              >
                <UiListGroupPressableItem itemClassName='justify-center'>
                  <UiLucideIcon as={KeyRoundIcon} size={18} className='text-foreground' />
                  <ListGroup.ItemTitle>{t('Recovery phrase')}</ListGroup.ItemTitle>
                </UiListGroupPressableItem>
              </Link>
            </View>
            <Separator orientation='vertical' />
            <View className='flex-1'>
              <UiListGroupPressableItem
                itemClassName='justify-center'
                accessibilityLabel={t('Add account')}
                onPress={onAdd}
              >
                <UiLucideIcon as={PlusIcon} size={18} className='text-foreground' />
                <ListGroup.ItemTitle>{t('Add')}</ListGroup.ItemTitle>
              </UiListGroupPressableItem>
            </View>
          </View>
        </>
      )}
    </ListGroup>
  )
}
