import type { AccountGroupId, AccountsState } from '@repo/wallet-core'
import { ControlField, Label } from 'heroui-native'
import { type RefObject, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native'

import { AccountAvatar } from '@/common/AccountAvatar'
import { listWallets } from '@/common/wallets'
import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'

// The rows scroll once they are taller than this share of the screen.
const MAX_LIST_SHARE = 0.5

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  accounts: AccountsState
  /** Those the dapp sees now. */
  selectedIds: readonly AccountGroupId[]
  isPending: boolean
  onSave: (accountGroupIds: AccountGroupId[]) => void
}

/** Which accounts the dapp sees, by recovery phrase: at least one. */
export function ChooseAccountsSheet({
  isOpen,
  onOpenChange,
  accounts,
  selectedIds,
  isPending,
  onSave,
}: Props) {
  const { t } = useTranslation()
  const scrollRef = useRef<ScrollViewInstance>(null)

  return (
    <UiBottomSheetControlled
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('Choose accounts')}
      isBusy={isPending}
      scrollableRef={scrollRef}
    >
      <AccountChoices
        scrollRef={scrollRef}
        accounts={accounts}
        selectedIds={selectedIds}
        isPending={isPending}
        onSave={onSave}
      />
    </UiBottomSheetControlled>
  )
}

type ChoicesProps = Pick<Props, 'accounts' | 'selectedIds' | 'isPending' | 'onSave'> & {
  scrollRef: RefObject<ScrollViewInstance | null>
}

function AccountChoices({ scrollRef, accounts, selectedIds, isPending, onSave }: ChoicesProps) {
  const { t } = useTranslation()
  const { height } = useWindowDimensions()
  const [chosen, setChosen] = useState<ReadonlySet<AccountGroupId>>(() => new Set(selectedIds))
  const wallets = listWallets(accounts)

  const toggle = (accountGroupId: AccountGroupId, isSelected: boolean) => {
    const next = new Set(chosen)

    if (isSelected) next.add(accountGroupId)
    else next.delete(accountGroupId)

    setChosen(next)
  }

  return (
    <>
      <ScrollView ref={scrollRef} style={{ maxHeight: height * MAX_LIST_SHARE, flexGrow: 0 }}>
        {wallets.map((wallet, index) => (
          <View key={wallet.walletId}>
            {wallets.length > 1 && (
              <UiText
                variant='body-small'
                role='heading'
                className={index === 0 ? 'text-muted pb-1' : 'text-muted pt-3 pb-1'}
              >
                {t('Phrase {{number}}', { number: wallet.number })}
              </UiText>
            )}
            {wallet.accountGroups.map(group => (
              <ControlField
                key={group.id}
                className='py-2.5'
                isSelected={chosen.has(group.id)}
                isDisabled={isPending}
                onSelectedChange={isSelected => toggle(group.id, isSelected)}
              >
                <ControlField.Indicator variant='checkbox' />
                <AccountAvatar account={group} size={28} />
                <Label className='flex-1'>
                  <Label.Text numberOfLines={1}>{group.name}</Label.Text>
                </Label>
              </ControlField>
            ))}
          </View>
        ))}
      </ScrollView>
      <UiButtonPending
        size='lg'
        isPending={isPending}
        isDisabled={chosen.size === 0}
        onPress={() =>
          // In the wallet's order, whatever order they were ticked in.
          onSave(
            wallets
              .flatMap(wallet => wallet.accountGroups.map(group => group.id))
              .filter(id => chosen.has(id)),
          )
        }
      >
        {t('Save')}
      </UiButtonPending>
    </>
  )
}
