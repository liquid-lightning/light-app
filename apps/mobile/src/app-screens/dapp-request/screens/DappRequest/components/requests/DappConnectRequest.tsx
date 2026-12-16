import {
  type AccountGroupId,
  type ConfirmationRequest,
  type DappConnectChain,
  type DappConnectConfirmationData,
  type DappConnectResult,
  type DappMethod,
} from '@repo/wallet-core'
import { Chip, ControlField, Description, Label, ListGroup, Separator } from 'heroui-native'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useRespond } from '@/app-screens/dapp-request/screens/DappRequest/hooks/use-respond'
import { dappClaimedHost, dappHost, dappName } from '@/common/DappRequesterIdentity'
import { useWalletMethodPresentation } from '@/common/use-wallet-method-presentation'
import UiControlFieldListItem from '@/ui/UiControlField/list-item'

import { ConfirmationPage } from '../ConfirmationPage'
import { ConfirmationNote, ConfirmationSection } from '../ConfirmationParts'

type Props = { id: string; request: ConfirmationRequest; data: DappConnectConfirmationData }

/** The chains of one family the dapp asked for, and the reads asked for on any of them. */
type FamilyRequest = {
  family: string
  chains: DappConnectChain[]
  reads: DappMethod[]
}

/**
 * Which accounts a dapp may see, and which of the reads it asked for go
 * without a prompt. The current and already connected accounts start chosen;
 * so does every requested read. A read's switch applies to every chain of its
 * family that asked for it.
 */
export function DappConnectRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const presentation = useWalletMethodPresentation()
  const familyRequests = useMemo(() => groupByFamily(data), [data])
  const [grantedAccounts, setGrantedAccounts] = useState<ReadonlySet<AccountGroupId>>(
    () =>
      new Set(
        data.accounts
          .filter(account => account.isCurrent || account.isConnected)
          .map(account => account.id),
      ),
  )
  // Keyed family + method id: one choice per family and method.
  const [grantedMethods, setGrantedMethods] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        familyRequests.flatMap(group =>
          group.reads.map(method => familyMethodKey(group.family, method.id)),
        ),
      ),
  )

  const host = dappHost(data.requester) ?? dappName(data.requester, t)

  const toggleAccount = (accountId: AccountGroupId, isSelected: boolean) =>
    setGrantedAccounts(current => withToggle(current, accountId, isSelected))

  const toggleMethod = (key: string, isSelected: boolean) =>
    setGrantedMethods(current => withToggle(current, key, isSelected))

  const connect = () =>
    respond({
      grantedAccountGroupIds: [...grantedAccounts],
      preApproved: Object.fromEntries(
        familyRequests.flatMap(group =>
          group.chains.map(chain => [
            chain.chainId,
            chain.methods
              .filter(
                method =>
                  method.read && grantedMethods.has(familyMethodKey(group.family, method.id)),
              )
              .map(method => method.id),
          ]),
        ),
      ),
    } satisfies DappConnectResult)

  return (
    <ConfirmationPage
      request={request}
      warnsOfMismatch
      network={data.chains.map(chain => chain.name).join(', ')}
      title={t('Connect to {{host}}', { host })}
      statement={t(
        'The dapp sees the accounts you choose. Every payment and signature still needs approval.',
      )}
      confirmLabel={t('Connect')}
      canConfirm={grantedAccounts.size > 0}
      onConfirm={connect}
    >
      {data.requester.verified.validation === 'INVALID' && (
        <ConfirmationNote tone='warning'>
          {t(
            'This dapp claims to be {{claimed}} but is {{host}}. It may be impersonating another site. Connect only if you trust {{host}}.',
            { claimed: dappClaimedHost(data.requester), host },
          )}
        </ConfirmationNote>
      )}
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
              <UiControlFieldListItem
                isSelected={isSelected}
                onSelectedChange={next => toggleAccount(account.id, next)}
              >
                <ControlField.Indicator variant='checkbox' />
                <Label className='flex-1'>
                  <Label.Text numberOfLines={1}>{account.name}</Label.Text>
                </Label>
                {tag !== undefined && <Chip size='sm'>{tag}</Chip>}
              </UiControlFieldListItem>
            </Fragment>
          )
        })}
      </ConfirmationSection>

      {familyRequests
        .filter(group => group.reads.length > 0)
        .map(group => (
          <ConfirmationSection
            key={group.family}
            title={t('Allow without approval')}
            aside={
              familyRequests.length > 1
                ? (presentation.familyName(group.family) ??
                  group.chains.map(chain => chain.name).join(', '))
                : undefined
            }
          >
            {group.reads.map((method, index) => {
              const key = familyMethodKey(group.family, method.id)
              const isSelected = grantedMethods.has(key)
              const copy = presentation.method(group.family, method.id)
              // An unknown method shows its id, a machine value.
              const label = copy?.label ?? method.id

              return (
                <Fragment key={method.id}>
                  {index > 0 && <Separator />}
                  <UiControlFieldListItem
                    isSelected={isSelected}
                    onSelectedChange={next => toggleMethod(key, next)}
                    accessibilityLabel={t('Allow {{method}} without approval', { method: label })}
                  >
                    <View className='flex-1'>
                      <Label>{label}</Label>
                      {copy !== undefined && <Description>{copy.description}</Description>}
                    </View>
                    <ControlField.Indicator />
                  </UiControlFieldListItem>
                </Fragment>
              )
            })}
          </ConfirmationSection>
        ))}
    </ConfirmationPage>
  )
}

const familyMethodKey = (family: string, methodId: string) => `${family}\u0000${methodId}`

/** The requested chains grouped by family, each group's requested reads once. */
function groupByFamily(data: DappConnectConfirmationData): FamilyRequest[] {
  const groups = new Map<string, FamilyRequest>()

  for (const chain of data.chains) {
    const group = groups.get(chain.family) ?? {
      family: chain.family,
      chains: [],
      reads: [],
    }
    group.chains.push(chain)
    for (const method of chain.methods) {
      if (method.read && !group.reads.some(known => known.id === method.id)) {
        group.reads.push(method)
      }
    }
    groups.set(chain.family, group)
  }

  return [...groups.values()]
}

function withToggle<T>(current: ReadonlySet<T>, item: T, isSelected: boolean): ReadonlySet<T> {
  const next = new Set(current)

  if (isSelected) next.add(item)
  else next.delete(item)

  return next
}
