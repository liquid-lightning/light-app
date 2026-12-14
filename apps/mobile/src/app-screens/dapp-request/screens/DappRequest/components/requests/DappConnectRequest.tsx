import {
  type AccountGroupId,
  type ConfirmationRequest,
  type DappConnectChain,
  type DappConnectConfirmationData,
  type DappConnectResult,
  type DappMethod,
} from '@repo/wallet-core'
import { Checkbox, ListGroup, Separator, Switch } from 'heroui-native'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { dappClaimedHost, dappHost, dappName } from '@/common/DappRequesterIdentity'
import { useWalletMethodPresentation } from '@/common/use-wallet-method-presentation'

import { ConfirmationPage } from '../ConfirmationPage'
import { ConfirmationNote, ConfirmationSection } from '../ConfirmationParts'
import { useRespond } from '../use-respond'

type Props = { id: string; request: ConfirmationRequest; data: DappConnectConfirmationData }

/** The chains of one chain group the dapp asked for, and the reads asked for on any of them. */
type ChainGroupRequest = {
  chainGroupId: string
  chains: DappConnectChain[]
  reads: DappMethod[]
}

/**
 * Which accounts a dapp may see, and which of the reads it asked for go
 * without a prompt. The current and already connected accounts start chosen;
 * so does every requested read. A read's switch applies to every chain of its
 * chain group that asked for it.
 */
export function DappConnectRequest({ id, request, data }: Props) {
  const { t } = useTranslation()
  const respond = useRespond(id)
  const presentation = useWalletMethodPresentation()
  const chainGroups = useMemo(() => groupByChainGroup(data), [data])
  const [grantedAccounts, setGrantedAccounts] = useState<ReadonlySet<AccountGroupId>>(
    () =>
      new Set(
        data.accounts
          .filter(account => account.isCurrent || account.isConnected)
          .map(account => account.id),
      ),
  )
  // Keyed chain group id + method id: one choice per chain group and method.
  const [grantedMethods, setGrantedMethods] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        chainGroups.flatMap(group =>
          group.reads.map(method => chainGroupMethodKey(group.chainGroupId, method.id)),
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
        chainGroups.flatMap(group =>
          group.chains.map(chain => [
            chain.chainId,
            chain.methods
              .filter(
                method =>
                  method.read &&
                  grantedMethods.has(chainGroupMethodKey(group.chainGroupId, method.id)),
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

      {chainGroups
        .filter(group => group.reads.length > 0)
        .map(group => (
          <ConfirmationSection
            key={group.chainGroupId}
            title={t('Allow without approval')}
            aside={
              chainGroups.length > 1
                ? (presentation.chainGroupName(group.chainGroupId) ??
                  group.chains.map(chain => chain.name).join(', '))
                : undefined
            }
          >
            {group.reads.map((method, index) => {
              const key = chainGroupMethodKey(group.chainGroupId, method.id)
              const isSelected = grantedMethods.has(key)
              const copy = presentation.method(group.chainGroupId, method.id)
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

const chainGroupMethodKey = (chainGroupId: string, methodId: string) =>
  `${chainGroupId}\u0000${methodId}`

/** The requested chains grouped by chain group, each group's requested reads once. */
function groupByChainGroup(data: DappConnectConfirmationData): ChainGroupRequest[] {
  const groups = new Map<string, ChainGroupRequest>()

  for (const chain of data.chains) {
    const group = groups.get(chain.chainGroupId) ?? {
      chainGroupId: chain.chainGroupId,
      chains: [],
      reads: [],
    }
    group.chains.push(chain)
    for (const method of chain.methods) {
      if (method.read && !group.reads.some(known => known.id === method.id)) {
        group.reads.push(method)
      }
    }
    groups.set(chain.chainGroupId, group)
  }

  return [...groups.values()]
}

function withToggle<T>(current: ReadonlySet<T>, item: T, isSelected: boolean): ReadonlySet<T> {
  const next = new Set(current)

  if (isSelected) next.add(item)
  else next.delete(item)

  return next
}
