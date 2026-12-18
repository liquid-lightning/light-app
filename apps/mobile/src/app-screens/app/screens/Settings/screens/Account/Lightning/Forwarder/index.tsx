import type { AccountGroupId, ChainId, LightningAvailability } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { type ScopedChain, useWalletSelection, walletQueries } from '@/api/modules/wallet'
import { useAccountLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

/** What the choice reads of a network's Lightning (`useAccountLightningChains`). */
type LightningOffer = {
  scopedChain: ScopedChain
  availability: LightningAvailability | undefined
  isAvailable: boolean
  error: unknown
}

type DefaultChain =
  | { kind: 'pending' }
  | { kind: 'failed' }
  | { kind: 'chain'; chainId: ChainId }
  | { kind: 'none' }

/**
 * The network an account's Lightning opens on: the first network offering it
 * among each family's selected network, then among the wallet's others; when
 * none does, the wallet's first network. A network before it whose offer is
 * still unknown (reading, or failed) decides nothing yet.
 */
function defaultChainOf(chains: LightningOffer[], selectedIds: ChainId[]): DefaultChain {
  const preferred = [
    ...chains.filter(({ scopedChain }) => selectedIds.includes(scopedChain.chain.id)),
    ...chains.filter(({ scopedChain }) => !selectedIds.includes(scopedChain.chain.id)),
  ]

  for (const chain of preferred) {
    if (chain.isAvailable) return { kind: 'chain', chainId: chain.scopedChain.chain.id }

    if (chain.availability === undefined) return { kind: chain.error ? 'failed' : 'pending' }
  }

  const [first] = chains

  return first ? { kind: 'chain', chainId: first.scopedChain.chain.id } : { kind: 'none' }
}

/**
 * An account's Lightning without a network named: forwards to the network it
 * opens on (`defaultChainOf`). The global network selection only orders the
 * choice; the account's Lightning page switches networks on its own.
 */
export default function AccountLightningForwarder() {
  const { t } = useTranslation()

  return (
    <>
      <Stack.Screen options={{ title: t('Lightning') }} />
      <AccountLightningForward />
    </>
  )
}

function AccountLightningForward() {
  const { t } = useTranslation()
  const { accountGroupId } = useLocalSearchParams<'/settings/account/[accountGroupId]/lightning'>()
  const accounts = useQuery(walletQueries.accounts())
  // The id comes from the URL: only an account of this wallet is trusted.
  const account = accounts.data?.accountGroups.find(group => group.id === accountGroupId)

  if (!accounts.data && accounts.isPending) return <LoadingPage />

  if (!accounts.data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t('Something went wrong while reading the wallet. Try again.')}
          onRetry={() => void accounts.refetch()}
          isRetrying={accounts.isFetching}
        />
      </UiPage>
    )
  }

  if (!account) return <Redirect href='/settings' />

  return <DefaultChainRedirect accountGroupId={account.id} />
}

function DefaultChainRedirect({ accountGroupId }: { accountGroupId: AccountGroupId }) {
  const { t } = useTranslation()
  const { selected } = useWalletSelection()
  const chains = useAccountLightningChains(accountGroupId)
  const defaultChain = defaultChainOf(
    chains,
    selected.map(({ chain }) => chain.id),
  )

  if (defaultChain.kind === 'pending') return <LoadingPage />

  // Not knowing whether a network offers Lightning must not pass it over.
  if (defaultChain.kind === 'failed') {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load Lightning")}
          onRetry={() =>
            chains.filter(chain => chain.availability === undefined).forEach(chain => chain.retry())
          }
        />
      </UiPage>
    )
  }

  // Every family's built-in networks are always there; a wallet without one has no page to open.
  if (defaultChain.kind === 'none') {
    return (
      <Redirect
        href={{ pathname: '/settings/account/[accountGroupId]', params: { accountGroupId } }}
      />
    )
  }

  return (
    <Redirect
      href={{
        pathname: '/settings/account/[accountGroupId]/lightning/[chainId]',
        params: { accountGroupId, chainId: defaultChain.chainId },
      }}
    />
  )
}

/** The custody disclosure and the action under it, still reading. */
function LoadingPage() {
  const { t } = useTranslation()

  return (
    <UiPage scrollEnabled={false}>
      <UiSkeleton label={t('Loading')}>
        <SkeletonGroup.Item className='h-64 w-full rounded-3xl' />
        <UiSkeleton.Button size='lg' />
      </UiSkeleton>
    </UiPage>
  )
}
