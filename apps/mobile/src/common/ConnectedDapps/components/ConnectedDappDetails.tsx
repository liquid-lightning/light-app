import { type AccountGroupRecord, type ConnectedDappView } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { type Href, Redirect, router, Stack } from 'expo-router'
import {
  Button,
  Chip,
  ControlField,
  Description,
  Label,
  ListGroup,
  Separator,
  SkeletonGroup,
} from 'heroui-native'
import { EyeIcon, PenLineIcon } from 'lucide-react-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { walletMutations, walletQueries } from '@/api/modules/wallet'
import { DangerConfirmDialog } from '@/common/DangerConfirmDialog'
import { dappHost, dappName, DappVerification } from '@/common/DappRequesterIdentity'
import { useWalletMethodPresentation } from '@/common/use-wallet-method-presentation'
import { emitter } from '@/core'
import UiAvatarInitialShared from '@/ui/UiAvatar/initial-shared'
import UiControlFieldListItem from '@/ui/UiControlField/list-item'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupSection from '@/ui/UiListGroup/section'
import UiListGroupSectionSkeleton from '@/ui/UiListGroup/section-skeleton'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

import { dappTransitionTag } from '../dapp-transition-tag'
import { useDisconnectDapp } from '../hooks/use-disconnect-dapp'

type ConnectedDappDetailsProps = {
  accountGroupId: string
  sessionId: string
  /** The account's dapps, where the page goes once its account or dapp is gone. */
  listHref: Href
}

/**
 * One account's connected dapp: which methods it may call without approval,
 * and its disconnect. Settings and the dapps modal each open it from their list.
 */
export function ConnectedDappDetails({
  accountGroupId,
  sessionId,
  listHref,
}: ConnectedDappDetailsProps) {
  const { t } = useTranslation()
  const accounts = useQuery(walletQueries.accounts())
  const dappSessions = useQuery(walletQueries.dappSessions())

  if ((!accounts.data && accounts.isPending) || (!dappSessions.data && dappSessions.isPending)) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading connected dapps')}>
          <View className='mb-2 items-center gap-2'>
            <SkeletonGroup.Item className='mb-2 size-16 rounded-full' />
            <SkeletonGroup.Item className='h-7 w-40 rounded-md' />
            <SkeletonGroup.Item className='h-3 w-48 rounded-md' />
            <SkeletonGroup.Item className='h-3 w-32 rounded-md' />
          </View>
          <UiListGroupSectionSkeleton rows={3} prefix='icon' hasDescription />
          <UiSkeleton.Button />
        </UiSkeleton>
      </UiPage>
    )
  }

  if (!accounts.data || !dappSessions.data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load connected dapps")}
          description={t('Try again in a moment.')}
          onRetry={() => {
            void accounts.refetch()
            void dappSessions.refetch()
          }}
        />
      </UiPage>
    )
  }

  // The ids come from the URL, so they may name no account or dapp, or one just removed.
  const group = accounts.data.accountGroups.find(candidate => candidate.id === accountGroupId)

  if (!group) return <Redirect href={listHref} />

  return (
    <ConnectedDappItemContent
      group={group}
      dapps={dappSessions.data}
      sessionId={sessionId}
      listHref={listHref}
    />
  )
}

type ContentProps = {
  group: AccountGroupRecord
  dapps: ConnectedDappView[]
  sessionId: string
  listHref: Href
}

function ConnectedDappItemContent({ group, dapps, sessionId, listHref }: ContentProps) {
  const { t } = useTranslation()
  const { disconnect, disconnectingId, disconnectedId } = useDisconnectDapp(group.id)
  const presentation = useWalletMethodPresentation()
  const [isConfirming, setIsConfirming] = useState(false)

  const dapp = dapps.find(
    candidate => candidate.sessionId === sessionId && candidate.accountGroupIds.includes(group.id),
  )

  if (!dapp) {
    // Disconnecting from this page goes back once it settles.
    if (disconnectingId === sessionId || disconnectedId === sessionId) return null

    return <Redirect href={listHref} />
  }

  const isDisconnecting = disconnectingId === dapp.sessionId
  const familyPolicies = groupByFamily(dapp)
  const name = dappName(dapp.requester, t)
  const host = dappHost(dapp.requester)
  const origin =
    host === undefined ? group.name : t('{{host}} · {{account}}', { host, account: group.name })

  return (
    <>
      <Stack.Screen options={{ title: name }} />

      <UiPage>
        <View className='mb-2 items-center gap-1'>
          <View className='mb-2'>
            <UiAvatarInitialShared
              size='lg'
              name={name}
              transitionTag={dappTransitionTag(dapp.sessionId)}
            />
          </View>
          <UiText variant='title-large' className='text-foreground text-center' numberOfLines={1}>
            {name}
          </UiText>
          <UiText variant='caption2' className='text-muted text-center' numberOfLines={1}>
            {origin}
          </UiText>
          <UiText variant='caption2' className='text-muted text-center' numberOfLines={1}>
            {dapp.chains.map(chain => chain.name).join(', ')}
          </UiText>
          {/* heroui's Chip aligns itself to the start, whatever its parent centers. */}
          <View className='self-center'>
            <DappVerification requester={dapp.requester} className='text-center' />
          </View>
        </View>

        {familyPolicies.map(policy => (
          <View key={policy.family} className='gap-2'>
            {familyPolicies.length > 1 && (
              <UiText variant='title-medium' role='heading'>
                {presentation.familyName(policy.family) ??
                  policy.chains.map(chain => chain.name).join(', ')}
              </UiText>
            )}
            <View className='gap-6'>
              <MethodPolicy dapp={dapp} policy={policy} />
            </View>
          </View>
        ))}

        <Button
          variant='danger-soft'
          accessibilityLabel={t('Disconnect {{host}}', { host: host ?? name })}
          onPress={() => setIsConfirming(true)}
        >
          {t('Disconnect')}
        </Button>
      </UiPage>
      <DangerConfirmDialog
        isOpen={isConfirming}
        onOpenChange={setIsConfirming}
        title={t('Disconnect {{host}}?', { host: host ?? name })}
        description={t(
          'The dapp no longer sees {{account}}. To use it again, connect it from the dapp.',
          { account: group.name },
        )}
        confirmLabel={t('Disconnect')}
        pendingLabel={t('Disconnecting…')}
        isPending={isDisconnecting}
        onConfirm={() => disconnect(dapp.sessionId, () => router.back())}
      />
    </>
  )
}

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

function MethodPolicy({ dapp, policy }: { dapp: ConnectedDappView; policy: FamilyPolicy }) {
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
      {reads.length > 0 && (
        <UiListGroupSection
          title={t('Allowed without approval')}
          description={t(
            'The dapp reads these without opening a confirmation. Switch one off to approve each request.',
          )}
        >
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
                  <UiLucideIcon as={EyeIcon} size={20} className='text-accent' />
                  <View className='flex-1'>
                    <Label>{label}</Label>
                    {copy?.description !== undefined && (
                      <Description>{copy.description}</Description>
                    )}
                  </View>
                  <ControlField.Indicator />
                </UiControlFieldListItem>
              </Fragment>
            )
          })}
        </UiListGroupSection>
      )}

      {writes.length > 0 && (
        <UiListGroupSection
          title={t('Needs approval')}
          description={t(
            'Every request opens a confirmation. These can never be allowed in advance.',
          )}
        >
          {writes.map((method, index) => {
            const copy = presentation.method(family, method)

            return (
              <Fragment key={method}>
                {index > 0 && <Separator />}
                <ListGroup.Item>
                  <ListGroup.ItemPrefix>
                    <UiLucideIcon as={PenLineIcon} size={20} className='text-warning' />
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle>{copy?.label ?? method}</ListGroup.ItemTitle>
                    {copy?.description !== undefined && (
                      <ListGroup.ItemDescription>{copy.description}</ListGroup.ItemDescription>
                    )}
                  </ListGroup.ItemContent>
                  <ListGroup.ItemSuffix>
                    <Chip size='sm' variant='soft' color='default'>
                      {t('Each time')}
                    </Chip>
                  </ListGroup.ItemSuffix>
                </ListGroup.Item>
              </Fragment>
            )
          })}
        </UiListGroupSection>
      )}
    </>
  )
}
