import {
  type AccountGroupId,
  type ConfirmationRequest,
  type DappConnectConfirmationData,
  type DappConnectResult,
  hostOf,
  PRE_APPROVABLE_METHODS,
} from '@repo/wallet-core'
import { Checkbox, ListGroup, Separator, Switch } from 'heroui-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useWalletMethodPresentation } from '@/common/use-wallet-method-presentation'

import { ConfirmationPage } from '../ConfirmationPage'
import { ConfirmationSection } from '../ConfirmationParts'
import { useRespond } from '../use-respond'

type Props = { id: string; request: ConfirmationRequest; data: DappConnectConfirmationData }

/**
 * Which accounts a dapp may see, and which of the reads it asked for go
 * without a prompt. The current and already connected accounts start chosen;
 * so does every requested read.
 */
export function DappConnectRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const presentMethod = useWalletMethodPresentation()
  const preApprovable = PRE_APPROVABLE_METHODS.filter(method => data.methods.includes(method.id))
  const [grantedAccounts, setGrantedAccounts] = useState<ReadonlySet<AccountGroupId>>(
    () =>
      new Set(
        data.accounts
          .filter(account => account.isCurrent || account.isConnected)
          .map(account => account.id),
      ),
  )
  const [grantedMethods, setGrantedMethods] = useState<ReadonlySet<string>>(
    () => new Set(preApprovable.map(method => method.id)),
  )

  const host = hostOf(data.origin) ?? data.origin

  const toggleAccount = (accountId: AccountGroupId, isSelected: boolean) =>
    setGrantedAccounts(current => withToggle(current, accountId, isSelected))

  const toggleMethod = (methodId: string, isSelected: boolean) =>
    setGrantedMethods(current => withToggle(current, methodId, isSelected))

  const connect = () =>
    respond({
      grantedAccountGroupIds: [...grantedAccounts],
      grantedMethods: [...grantedMethods],
    } satisfies DappConnectResult)

  return (
    <ConfirmationPage
      request={request}
      network={data.networks.join(', ')}
      title={t('Connect to {{host}}', { host })}
      statement={t(
        'The dapp sees the accounts you choose. Every payment and signature still needs approval.',
      )}
      confirmLabel={t('Connect')}
      canConfirm={grantedAccounts.size > 0}
      onConfirm={connect}
    >
      <ConfirmationSection title={t('Accounts')}>
        {data.accounts.length === 0 && (
          <ListGroup.Item>
            <ListGroup.ItemContent>
              <ListGroup.ItemDescription>{t('No accounts available.')}</ListGroup.ItemDescription>
            </ListGroup.ItemContent>
          </ListGroup.Item>
        )}
        {data.accounts.map((account, index) => {
          const isSelected = grantedAccounts.has(account.id)
          const tag = (() => {
            if (account.isCurrent) return t('Current')
            if (account.isConnected) return t('Connected')
            return undefined
          })()

          return (
            <Fragment key={account.id}>
              {index > 0 && <Separator />}
              <ListGroup.Item
                onPress={() => toggleAccount(account.id, !isSelected)}
                accessibilityRole='checkbox'
                accessibilityState={{ checked: isSelected }}
              >
                <ListGroup.ItemPrefix>
                  <Checkbox
                    isSelected={isSelected}
                    onSelectedChange={next => toggleAccount(account.id, next)}
                  />
                </ListGroup.ItemPrefix>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle numberOfLines={1}>{account.name}</ListGroup.ItemTitle>
                </ListGroup.ItemContent>
                {tag !== undefined && (
                  <ListGroup.ItemSuffix>
                    <ListGroup.ItemDescription>{tag}</ListGroup.ItemDescription>
                  </ListGroup.ItemSuffix>
                )}
              </ListGroup.Item>
            </Fragment>
          )
        })}
      </ConfirmationSection>

      {preApprovable.length > 0 && (
        <ConfirmationSection title={t('Allow without approval')}>
          {preApprovable.map((method, index) => {
            const isSelected = grantedMethods.has(method.id)
            const copy = presentMethod(method.id)
            // An unknown method shows its id, a machine value.
            const label = copy?.label ?? method.id

            return (
              <Fragment key={method.id}>
                {index > 0 && <Separator />}
                <ListGroup.Item
                  onPress={() => toggleMethod(method.id, !isSelected)}
                  accessibilityRole='switch'
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={t('Allow {{method}} without approval', { method: label })}
                >
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle>{label}</ListGroup.ItemTitle>
                    {copy !== undefined && (
                      <ListGroup.ItemDescription>{copy.description}</ListGroup.ItemDescription>
                    )}
                  </ListGroup.ItemContent>
                  <ListGroup.ItemSuffix>
                    <Switch
                      isSelected={isSelected}
                      onSelectedChange={next => toggleMethod(method.id, next)}
                    />
                  </ListGroup.ItemSuffix>
                </ListGroup.Item>
              </Fragment>
            )
          })}
        </ConfirmationSection>
      )}
    </ConfirmationPage>
  )
}

function withToggle<T>(current: ReadonlySet<T>, item: T, isSelected: boolean): ReadonlySet<T> {
  const next = new Set(current)

  if (isSelected) next.add(item)
  else next.delete(item)

  return next
}
