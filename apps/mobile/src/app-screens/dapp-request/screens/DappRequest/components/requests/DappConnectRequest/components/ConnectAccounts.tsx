import type { AccountGroupId, AccountsState, DappConnectAccount } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Chip, ControlField, Description, Label, ListGroup, Separator } from 'heroui-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletQueries } from '@/api/modules/wallet'
import { ConfirmationSection } from '@/app-screens/dapp-request/screens/DappRequest/components/ConfirmationParts'
import { usePhraseNumber } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-phrase-number'
import { AccountAvatar } from '@/common/AccountAvatar'
import { ChooseAccountsSheet } from '@/common/ChooseAccountsSheet'
import UiControlFieldListItem from '@/ui/UiControlField/list-item'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'

// Up to as many accounts are ticked in place; more are picked in a sheet, the first of the
// chosen ones shown, so the list never pushes the rest of the page away.
const MAX_LISTED = 3

type Props = {
  /** The accounts the dapp may be given. */
  accounts: readonly DappConnectAccount[]
  chosenIds: ReadonlySet<AccountGroupId>
  onChange: (chosenIds: ReadonlySet<AccountGroupId>) => void
}

/** Which accounts the dapp will see. */
export function ConnectAccounts({ accounts, chosenIds, onChange }: Props) {
  const { t } = useTranslation()
  const state = useQuery(walletQueries.accounts()).data

  return (
    <ConfirmationSection title={t('Accounts')}>
      {(() => {
        if (accounts.length === 0) {
          return (
            <ListGroup.Item>
              <ListGroup.ItemContent>
                <ListGroup.ItemDescription>{t('No accounts available.')}</ListGroup.ItemDescription>
              </ListGroup.ItemContent>
            </ListGroup.Item>
          )
        }

        if (accounts.length > MAX_LISTED && state) {
          return (
            <ChosenAccounts
              accounts={accounts}
              state={state}
              chosenIds={chosenIds}
              onChange={onChange}
            />
          )
        }

        return accounts.map((account, index) => (
          <Fragment key={account.id}>
            {index > 0 && <Separator />}
            <UiControlFieldListItem
              isSelected={chosenIds.has(account.id)}
              onSelectedChange={isSelected => {
                const next = new Set(chosenIds)

                if (isSelected) next.add(account.id)
                else next.delete(account.id)

                onChange(next)
              }}
            >
              <ControlField.Indicator variant='checkbox' />
              <AccountName account={account} />
            </UiControlFieldListItem>
          </Fragment>
        ))
      })()}
    </ConfirmationSection>
  )
}

type ChosenProps = Props & { state: AccountsState }

/** The accounts chosen so far, and the sheet with all of them. */
function ChosenAccounts({ accounts, state, chosenIds, onChange }: ChosenProps) {
  const { t } = useTranslation()
  const [isChoosing, setIsChoosing] = useState(false)
  const chosen = accounts.filter(({ id }) => chosenIds.has(id))

  return (
    <>
      {chosen.slice(0, MAX_LISTED).map(account => (
        <Fragment key={account.id}>
          <ListGroup.Item>
            <ListGroup.ItemPrefix>
              <AccountAvatar account={account} />
            </ListGroup.ItemPrefix>
            <AccountName account={account} />
          </ListGroup.Item>
          <Separator />
        </Fragment>
      ))}
      <UiListGroupValueItem
        title={t('Choose accounts')}
        value={t('{{chosen}} of {{total}}', { chosen: chosen.length, total: accounts.length })}
        onPress={() => setIsChoosing(true)}
      />
      <ChooseAccountsSheet
        isOpen={isChoosing}
        onOpenChange={setIsChoosing}
        accounts={{
          ...state,
          accountGroups: state.accountGroups.filter(group =>
            accounts.some(({ id }) => id === group.id),
          ),
        }}
        selectedIds={[...chosenIds]}
        isPending={false}
        onSave={ids => {
          onChange(new Set(ids))
          setIsChoosing(false)
        }}
      />
    </>
  )
}

/** An account by its name, what it is now, and its recovery phrase when there are several. */
function AccountName({ account }: { account: DappConnectAccount }) {
  const { t } = useTranslation()
  const phraseNumberOf = usePhraseNumber()
  const phraseNumber = phraseNumberOf(account.id)
  const tag = (() => {
    if (account.isCurrent) return t('Current')
    if (account.isConnected) return t('Connected')

    return undefined
  })()

  return (
    <View className='flex-1'>
      <View className='flex-row items-center gap-2'>
        <Label className='shrink'>
          <Label.Text numberOfLines={1}>{account.name}</Label.Text>
        </Label>
        {tag !== undefined && (
          <Chip size='sm' variant='soft' color='default' className='self-center'>
            {tag}
          </Chip>
        )}
      </View>
      {phraseNumber !== undefined && (
        <Description>{t('Phrase {{number}}', { number: phraseNumber })}</Description>
      )}
    </View>
  )
}
