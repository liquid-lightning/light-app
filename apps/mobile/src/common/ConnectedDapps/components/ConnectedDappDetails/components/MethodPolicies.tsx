import type { ConnectedDappView } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { ControlField, Description, Label, ListGroup, Separator } from 'heroui-native'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletMutations } from '@/api/modules/wallet'
import { useWalletMethodPresentation } from '@/common/use-wallet-method-presentation'
import { emitter } from '@/core'
import UiControlFieldListItem from '@/ui/UiControlField/list-item'
import UiListGroupSection from '@/ui/UiListGroup/section'
import { UiText } from '@/ui/UiText'

/** The dapp's chains of one family and the methods served on any of them. */
type FamilyPolicy = {
  family: string
  chains: ConnectedDappView['chains']
  reads: string[]
  writes: string[]
}

const servesMethod = (chain: ConnectedDappView['chains'][number], method: string) =>
  chain.methods.some(served => served.id === method)

function groupByFamily(dapp: ConnectedDappView): FamilyPolicy[] {
  const familyPolicies = new Map<string, FamilyPolicy>()

  for (const chain of dapp.chains) {
    const policy = familyPolicies.get(chain.family) ?? {
      family: chain.family,
      chains: [],
      reads: [],
      writes: [],
    }
    policy.chains.push(chain)
    for (const method of chain.methods) {
      if (policy.reads.includes(method.id) || policy.writes.includes(method.id)) continue
      ;(method.read ? policy.reads : policy.writes).push(method.id)
    }
    familyPolicies.set(chain.family, policy)
  }

  return [...familyPolicies.values()]
}

/**
 * What the dapp may do, a card per chain family: its reads, each allowed in advance or not, and
 * what always asks.
 */
export function MethodPolicies({ dapp }: { dapp: ConnectedDappView }) {
  const { t } = useTranslation()
  const presentation = useWalletMethodPresentation()
  const policies = groupByFamily(dapp)

  const titleOf = ({ family, chains }: FamilyPolicy) => {
    if (policies.length === 1) return t('Allow without approval')

    return t('Allow without approval on {{family}}', {
      family: presentation.familyName(family) ?? chains.map(chain => chain.name).join(', '),
    })
  }

  return (
    <View className='gap-3'>
      <View className='gap-6'>
        {policies.map(policy => (
          <UiListGroupSection key={policy.family} title={titleOf(policy)}>
            <MethodRows dapp={dapp} policy={policy} />
          </UiListGroupSection>
        ))}
      </View>
      <UiText variant='body-small' className='text-muted px-1'>
        {t('Every payment and signature still needs approval.')}
      </UiText>
    </View>
  )
}

function MethodRows({ dapp, policy }: { dapp: ConnectedDappView; policy: FamilyPolicy }) {
  const { t } = useTranslation()
  const setPolicy = useMutation(walletMutations.setDappSessionPolicy())
  const presentation = useWalletMethodPresentation()

  const { family, reads, writes } = policy
  // A change sends this family's whole policy, so one at a time per family.
  const isSetting = setPolicy.isPending

  // One choice per family: the method is allowed, or not, on every chain of
  // it that serves it. Chains of other groups are left out and keep their policy.
  const setAllowed = (method: string, allowed: boolean) => {
    const preApproved = Object.fromEntries(
      policy.chains.map(chain => {
        if (!servesMethod(chain, method)) return [chain.chainId, chain.preApproved]
        const others = chain.preApproved.filter(id => id !== method)

        return [chain.chainId, allowed ? [...others, method] : others]
      }),
    )

    setPolicy.mutate(
      { sessionId: dapp.sessionId, preApproved },
      {
        onError: () => {
          void emitter.emit('error', { message: t("Couldn't change the permission. Try again.") })
        },
      },
    )
  }

  return (
    <>
      {reads.map((method, index) => {
        const isAllowed = policy.chains
          .filter(chain => servesMethod(chain, method))
          .every(chain => chain.preApproved.includes(method))
        // A method the app has no copy for shows its id, untranslated.
        const copy = presentation.method(family, method)
        const label = copy?.label ?? method

        return (
          <Fragment key={method}>
            {index > 0 && <Separator />}
            <UiControlFieldListItem
              accessibilityLabel={t('Allow {{method}} without approval', { method: label })}
              isSelected={isAllowed}
              isDisabled={isSetting}
              onSelectedChange={selected => setAllowed(method, selected)}
            >
              <View className='flex-1'>
                <Label>{label}</Label>
                {copy?.description !== undefined && <Description>{copy.description}</Description>}
              </View>
              <ControlField.Indicator />
            </UiControlFieldListItem>
          </Fragment>
        )
      })}
      {writes.map((method, index) => (
        <Fragment key={method}>
          {(index > 0 || reads.length > 0) && <Separator />}
          <ListGroup.Item>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle className='text-muted font-normal'>
                {presentation.method(family, method)?.label ?? method}
              </ListGroup.ItemTitle>
            </ListGroup.ItemContent>
            <ListGroup.ItemDescription>{t('Each time')}</ListGroup.ItemDescription>
          </ListGroup.Item>
        </Fragment>
      ))}
    </>
  )
}
