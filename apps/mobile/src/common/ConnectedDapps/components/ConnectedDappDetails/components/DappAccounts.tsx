import type { AccountGroupId, AccountsState, ConnectedDappView } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { ListGroup, Separator } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { ChooseAccountsSheet } from '@/common/ChooseAccountsSheet'
import { emitter } from '@/core'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'
import UiRadioGroupListItem from '@/ui/UiRadioGroup/list-item'

type Props = {
  dapp: ConnectedDappView
  accounts: AccountsState
  /** Before the change is sent: the page's own account may be among those taken away. */
  onChoose: (accountGroupIds: AccountGroupId[]) => void
  onChosen: (accountGroupIds: AccountGroupId[]) => void
  onChooseFailed: () => void
}

/** The accounts the dapp sees, and, with several, the one it works with unless it asks for another. */
export function DappAccounts({ dapp, accounts, onChoose, onChosen, onChooseFailed }: Props) {
  const { t } = useTranslation()
  const [isChoosing, setIsChoosing] = useState(false)
  const setAccounts = useMutation(walletMutations.setDappSessionAccounts())
  const setDefault = useMutation(walletMutations.setDappSessionDefaultAccount())
  const shown = accounts.accountGroups.filter(group => dapp.accountGroupIds.includes(group.id))

  const save = async (accountGroupIds: AccountGroupId[]) => {
    onChoose(accountGroupIds)

    try {
      await setAccounts.mutateAsync({ sessionId: dapp.sessionId, accountGroupIds })
    } catch {
      onChooseFailed()
      void emitter.emit('error', { message: t("Couldn't change the accounts. Try again.") })
      return
    }

    setIsChoosing(false)
    onChosen(accountGroupIds)
  }

  return (
    <>
      <ListGroup>
        <UiListGroupValueItem
          title={t('Accounts')}
          value={shown.map(group => group.name).join(', ')}
          onPress={() => setIsChoosing(true)}
        />
        {shown.length > 1 && (
          <>
            <Separator />
            <UiRadioGroupListItem
              title={t('Default account')}
              options={shown.map(group => ({ value: group.id, label: group.name }))}
              value={dapp.defaultAccountGroupId ?? ''}
              isDisabled={setDefault.isPending}
              onValueChange={accountGroupId => {
                const account = shown.find(group => group.id === accountGroupId)

                if (!account) return

                setDefault.mutate(
                  { sessionId: dapp.sessionId, accountGroupId: account.id },
                  {
                    onError: () => {
                      void emitter.emit('error', {
                        message: t("Couldn't change the default account. Try again."),
                      })
                    },
                  },
                )
              }}
            />
          </>
        )}
      </ListGroup>
      <ChooseAccountsSheet
        isOpen={isChoosing}
        onOpenChange={setIsChoosing}
        accounts={accounts}
        selectedIds={dapp.accountGroupIds}
        isPending={setAccounts.isPending}
        onSave={accountGroupIds => void save(accountGroupIds)}
      />
    </>
  )
}
