import {
  type AccountGroupId,
  type ConfirmationRequest,
  type DappConnectConfirmationData,
  type DappConnectResult,
  type DappMethodDescriptor,
  hostOf,
} from '@repo/wallet-core'
import { Checkbox, ListGroup, Separator, Switch } from 'heroui-native'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useWalletMethodPresentation } from '@/common/use-wallet-method-presentation'

import { ConfirmationPage } from '../ConfirmationPage'
import { ConfirmationNote, ConfirmationSection } from '../ConfirmationParts'
import { useRespond } from '../use-respond'

type Props = { id: string; request: ConfirmationRequest; data: DappConnectConfirmationData }

/** The chains of one family the dapp asked for, and the family's reads it may allow without a prompt. */
type FamilyGroup = {
  familyId: string
  chainIds: string[]
  chainNames: string[]
  preApprovable: DappMethodDescriptor[]
}

/**
 * Which accounts a dapp may see, and which of the reads it asked for go
 * without a prompt. The current and already connected accounts start chosen;
 * so does every requested read. A read's switch applies to every chain of its
 * family.
 */
export function DappConnectRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const presentation = useWalletMethodPresentation()
  const families = useMemo(() => groupByFamily(data), [data])
  const [grantedAccounts, setGrantedAccounts] = useState<ReadonlySet<AccountGroupId>>(
    () =>
      new Set(
        data.accounts
          .filter(account => account.isCurrent || account.isConnected)
          .map(account => account.id),
      ),
  )
  // Keyed `familyId` + method id: one choice per family and method.
  const [grantedMethods, setGrantedMethods] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        families.flatMap(family =>
          family.preApprovable.map(method => familyMethodKey(family.familyId, method.id)),
        ),
      ),
  )

  const host = hostOf(data.requester.origin) ?? data.requester.origin

  const toggleAccount = (accountId: AccountGroupId, isSelected: boolean) =>
    setGrantedAccounts(current => withToggle(current, accountId, isSelected))

  const toggleMethod = (key: string, isSelected: boolean) =>
    setGrantedMethods(current => withToggle(current, key, isSelected))

  const connect = () =>
    respond({
      grantedAccountGroupIds: [...grantedAccounts],
      preApproved: Object.fromEntries(
        families.flatMap(family => {
          const methods = family.preApprovable
            .filter(method => grantedMethods.has(familyMethodKey(family.familyId, method.id)))
            .map(method => method.id)

          return family.chainIds.map(chainId => [chainId, methods])
        }),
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
      {data.requester.verification === 'mismatch' && (
        <ConfirmationNote tone='warning'>
          {t(
            "This dapp's domain doesn't match what it claims to be. It may be impersonating another site. Connect only if you trust {{host}}.",
            { host },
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

      {families
        .filter(family => family.preApprovable.length > 0)
        .map(family => (
          <ConfirmationSection
            key={family.familyId}
            title={t('Allow without approval')}
            aside={
              families.length > 1
                ? (presentation.familyName(family.familyId) ?? family.chainNames.join(', '))
                : undefined
            }
          >
            {family.preApprovable.map((method, index) => {
              const key = familyMethodKey(family.familyId, method.id)
              const isSelected = grantedMethods.has(key)
              const copy = presentation.method(family.familyId, method.id)
              // An unknown method shows its id, a machine value.
              const label = copy?.label ?? method.id

              return (
                <Fragment key={method.id}>
                  {index > 0 && <Separator />}
                  <ListGroup.Item
                    onPress={() => toggleMethod(key, !isSelected)}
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
                        onSelectedChange={next => toggleMethod(key, next)}
                      />
                    </ListGroup.ItemSuffix>
                  </ListGroup.Item>
                </Fragment>
              )
            })}
          </ConfirmationSection>
        ))}
    </ConfirmationPage>
  )
}

const familyMethodKey = (familyId: string, methodId: string) => `${familyId}\u0000${methodId}`

/** The requested chains grouped by family, each with the family's pre-approvable methods once. */
function groupByFamily(data: DappConnectConfirmationData): FamilyGroup[] {
  const groups = new Map<string, FamilyGroup>()

  for (const chain of data.chains) {
    const group = groups.get(chain.familyId) ?? {
      familyId: chain.familyId,
      chainIds: [],
      chainNames: [],
      preApprovable: [],
    }
    group.chainIds.push(chain.chainId)
    group.chainNames.push(chain.name)
    for (const method of chain.methods) {
      if (method.preApprovable && !group.preApprovable.some(known => known.id === method.id)) {
        group.preApprovable.push(method)
      }
    }
    groups.set(chain.familyId, group)
  }

  return [...groups.values()]
}

function withToggle<T>(current: ReadonlySet<T>, item: T, isSelected: boolean): ReadonlySet<T> {
  const next = new Set(current)

  if (isSelected) next.add(item)
  else next.delete(item)

  return next
}
