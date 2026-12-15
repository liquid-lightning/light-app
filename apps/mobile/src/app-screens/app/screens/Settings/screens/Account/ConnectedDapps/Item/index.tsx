import { type AccountGroupRecord, type ConnectedDappView } from '@repo/wallet-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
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
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'

import { walletMutations, walletQueries } from '@/api/modules/wallet'
import { useDisconnectDapp } from '@/app-screens/app/components/ConnectedDapps/hooks/use-disconnect-dapp'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import {
  SettingsGroupSkeleton,
  SettingsPageSkeleton,
} from '@/app-screens/app/screens/Settings/components/SettingsSkeleton'
import { dappHost, dappName, DappVerification } from '@/common/DappRequesterIdentity'
import { useWalletMethodPresentation } from '@/common/use-wallet-method-presentation'
import { emitter } from '@/core'
import { useAppPaddings } from '@/theme/utils'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import { UiEmpty, UiEmptyDescription, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

/** One connected dapp: which methods it may call without approval, and its disconnect. */
export default function ConnectedDappItem() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { accountGroupId, sessionId } =
    useLocalSearchParams<'/settings/account/[accountGroupId]/connected-dapps/[sessionId]'>()
  const accounts = useQuery(walletQueries.accounts())
  const dappSessions = useQuery(walletQueries.dappSessions())

  if ((!accounts.data && accounts.isPending) || (!dappSessions.data && dappSessions.isPending)) {
    return (
      <SettingsPageSkeleton accessibilityLabel={t('Loading connected dapps')}>
        <View className='mb-8 items-center gap-2'>
          <SkeletonGroup.Item className='mb-2 size-16 rounded-full' />
          <SkeletonGroup.Item className='h-7 w-40 rounded-md' />
          <SkeletonGroup.Item className='h-3 w-48 rounded-md' />
          <SkeletonGroup.Item className='h-3 w-32 rounded-md' />
        </View>
        <SettingsGroupSkeleton rows={3} leading='icon' hasDescription />
        <SkeletonGroup.Item className='h-10 w-full rounded-full' />
      </SettingsPageSkeleton>
    )
  }

  if (!accounts.data || !dappSessions.data) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t('Couldn’t load connected dapps')}</UiEmptyTitle>
            <UiEmptyDescription>{t('Try again in a moment.')}</UiEmptyDescription>
          </UiEmptyHeader>
          <Button
            onPress={() => {
              void accounts.refetch()
              void dappSessions.refetch()
            }}
          >
            {t('Try again')}
          </Button>
        </UiEmpty>
      </View>
    )
  }

  // The ids come from the URL, so they may name no account or dapp, or one just removed.
  const group = accounts.data.accountGroups.find(candidate => candidate.id === accountGroupId)

  if (!group) return <Redirect href='/settings' />

  return <ConnectedDappItemContent group={group} dapps={dappSessions.data} sessionId={sessionId} />
}

type ContentProps = {
  group: AccountGroupRecord
  dapps: ConnectedDappView[]
  sessionId: string
}

function ConnectedDappItemContent({ group, dapps, sessionId }: ContentProps) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { disconnect, disconnectingId, disconnectedId } = useDisconnectDapp(group.id)
  const presentation = useWalletMethodPresentation()

  const dapp = dapps.find(
    candidate => candidate.sessionId === sessionId && candidate.accountGroupIds.includes(group.id),
  )

  if (!dapp) {
    // Disconnecting from this page goes back once it settles.
    if (disconnectingId === sessionId || disconnectedId === sessionId) return null

    return (
      <Redirect
        href={{
          pathname: '/settings/account/[accountGroupId]/connected-dapps',
          params: { accountGroupId: group.id },
        }}
      />
    )
  }

  const isDisconnecting = disconnectingId === dapp.sessionId
  const chainGroups = groupByChainGroup(dapp)
  const name = dappName(dapp.requester, t)
  const host = dappHost(dapp.requester)

  return (
    <>
      <Stack.Screen options={{ title: name }} />

      <ScrollView
        className='bg-background flex-1'
        contentInsetAdjustmentBehavior='automatic'
        contentContainerClassName='py-4'
        contentContainerStyle={{ paddingHorizontal: appPaddings.left }}
      >
        <View className='mb-8 items-center gap-1'>
          <UiAvatarInitial size='lg' name={name} className='mb-2' />
          <UiText variant='title-large' className='text-foreground text-center' numberOfLines={1}>
            {name}
          </UiText>
          <UiText variant='caption2' className='text-muted text-center' numberOfLines={1}>
            {host === undefined ? group.name : `${host} · ${group.name}`}
          </UiText>
          <UiText variant='caption2' className='text-muted text-center' numberOfLines={1}>
            {dapp.chains.map(chain => chain.name).join(', ')}
          </UiText>
          <DappVerification requester={dapp.requester} className='text-center' />
        </View>

        {chainGroups.map(chainGroup => (
          <View key={chainGroup.chainGroupId}>
            {chainGroups.length > 1 && (
              <UiText variant='title-medium' role='heading' className='mb-2'>
                {presentation.chainGroupName(chainGroup.chainGroupId) ??
                  chainGroup.chains.map(chain => chain.name).join(', ')}
              </UiText>
            )}
            <MethodPolicy dapp={dapp} chainGroup={chainGroup} />
          </View>
        ))}

        <Button
          variant='danger'
          accessibilityLabel={t('Disconnect {{host}}', { host: host ?? name })}
          isDisabled={isDisconnecting}
          onPress={() => disconnect(dapp.sessionId, () => router.back())}
        >
          {isDisconnecting ? t('Disconnecting…') : t('Disconnect')}
        </Button>
      </ScrollView>
    </>
  )
}

/** The dapp's chains of one chain group and the methods served on any of them. */
type ChainGroupPolicy = {
  chainGroupId: string
  chains: ConnectedDappView['chains']
  reads: string[]
  writes: string[]
}

const servesMethod = (chain: ConnectedDappView['chains'][number], method: string) =>
  chain.methods.some(served => served.id === method)

function groupByChainGroup(dapp: ConnectedDappView): ChainGroupPolicy[] {
  const chainGroups = new Map<string, ChainGroupPolicy>()

  for (const chain of dapp.chains) {
    const chainGroup = chainGroups.get(chain.chainGroupId) ?? {
      chainGroupId: chain.chainGroupId,
      chains: [],
      reads: [],
      writes: [],
    }
    chainGroup.chains.push(chain)
    for (const method of chain.methods) {
      if (chainGroup.reads.includes(method.id) || chainGroup.writes.includes(method.id)) continue
      ;(method.read ? chainGroup.reads : chainGroup.writes).push(method.id)
    }
    chainGroups.set(chain.chainGroupId, chainGroup)
  }

  return [...chainGroups.values()]
}

function MethodPolicy({
  dapp,
  chainGroup,
}: {
  dapp: ConnectedDappView
  chainGroup: ChainGroupPolicy
}) {
  const { t } = useTranslation()
  const setPolicy = useMutation(walletMutations.setDappSessionPolicy())

  const presentation = useWalletMethodPresentation()

  const { chainGroupId, reads, writes } = chainGroup
  // A change sends this chain group's whole policy, so one at a time per chain group.
  const isSetting = setPolicy.isPending

  // One choice per chain group: the method is allowed, or not, on every chain of
  // it that serves it. Chains of other groups are left out and keep their policy.
  const setAllowed = (method: string, allowed: boolean) => {
    const preApproved = Object.fromEntries(
      chainGroup.chains.map(chain => {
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
        <SettingsGroup
          title={t('Allowed without approval')}
          description={t(
            'The dapp reads these without opening a confirmation. Switch one off to approve each request.',
          )}
        >
          {reads.map((method, index) => {
            const isAllowed = chainGroup.chains
              .filter(chain => servesMethod(chain, method))
              .every(chain => chain.preApproved.includes(method))
            // A method the app has no copy for shows its id, untranslated.
            const copy = presentation.method(chainGroupId, method)
            const label = copy?.label ?? method

            return (
              <Fragment key={method}>
                {index > 0 && <Separator />}
                <ControlField
                  className='p-4'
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
                </ControlField>
              </Fragment>
            )
          })}
        </SettingsGroup>
      )}

      {writes.length > 0 && (
        <SettingsGroup
          title={t('Needs approval')}
          description={t(
            'Every request opens a confirmation. These can never be allowed in advance.',
          )}
        >
          {writes.map((method, index) => {
            const copy = presentation.method(chainGroupId, method)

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
                    <Chip size='sm'>{t('Each time')}</Chip>
                  </ListGroup.ItemSuffix>
                </ListGroup.Item>
              </Fragment>
            )
          })}
        </SettingsGroup>
      )}
    </>
  )
}
