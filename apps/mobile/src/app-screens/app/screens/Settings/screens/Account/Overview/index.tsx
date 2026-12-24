import type { AccountGroupRecord, AccountsState } from '@repo/wallet-core'
import { useQuery } from '@tanstack/react-query'
import { Link, Redirect, Stack, useLocalSearchParams } from 'expo-router'
import { ListGroup, Separator } from 'heroui-native'
import { KeyRoundIcon, PencilIcon, Trash2Icon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { walletQueries } from '@/api/modules/wallet'
import { LightningOffCard } from '@/app-screens/app/components/LightningOffCard'
import { RenameAccountSheet } from '@/app-screens/app/components/RenameAccountSheet'
import { TurnOnLightningSheet } from '@/app-screens/app/components/TurnOnLightningSheet'
import { useAccountLightningChains } from '@/app-screens/app/hooks/use-lightning-chains'
import { AccountAvatar } from '@/common/AccountAvatar'
import { familyUi } from '@/common/chain-families'
import { listWallets } from '@/common/wallets'
import UiButtonGhostDanger from '@/ui/UiButton/ghost-danger'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSectionSkeleton from '@/ui/UiListGroup/section-skeleton'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiStackHeaderButton } from '@/ui/UiStackHeaderButton'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

import { AccountDapps } from './components/AccountDapps'
import { LightningRow } from './components/LightningRow'
import { RemoveAccountSheet } from './components/RemoveAccountSheet'

type OpenSheet = 'rename' | 'remove' | 'lightning' | null

/** One account's settings: its name, Lightning, recovery phrase, dapps and removal. */
export default function AccountOverview() {
  const { t } = useTranslation()
  const { accountGroupId } = useLocalSearchParams<'/settings/account/[accountGroupId]'>()
  const accounts = useQuery(walletQueries.accounts())
  // Removing it from here goes back once it is done.
  const [isRemoving, setIsRemoving] = useState(false)

  const { data } = accounts

  if (!data && accounts.isPending) {
    return (
      <UiPage scrollEnabled={false}>
        <UiSkeleton label={t('Loading the accounts')}>
          <UiSkeleton.List rows={2} prefix='avatar' hasDescription suffixLines={0} hasSeparators />
          <UiListGroupSectionSkeleton rows={3} prefix='avatar' hasDescription />
        </UiSkeleton>
      </UiPage>
    )
  }

  if (!data) {
    return (
      <UiPage isCentered>
        <UiEmptyError
          title={t("Couldn't load the accounts")}
          onRetry={() => void accounts.refetch()}
          isRetrying={accounts.isFetching}
        />
      </UiPage>
    )
  }

  // The id comes from the URL, so it may name no account, or one just removed.
  const group = data.accountGroups.find(candidate => candidate.id === accountGroupId)

  if (!group && isRemoving) return null

  if (!group) return <Redirect href='/settings' />

  return <AccountOverviewContent group={group} accounts={data} onRemovingChange={setIsRemoving} />
}

type ContentProps = {
  group: AccountGroupRecord
  accounts: AccountsState
  onRemovingChange: (isRemoving: boolean) => void
}

function AccountOverviewContent({ group, accounts, onRemovingChange }: ContentProps) {
  const { t } = useTranslation()
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null)
  // Lightning shows where a network of the wallet has a service, whichever is selected.
  const lightning = useAccountLightningChains(group.id)
  const enabled = lightning.filter(chain => chain.isEnabled)
  const offered = lightning.flatMap(chain => (chain.isAvailable ? [chain.scopedChain] : []))
  const [firstOffered] = offered

  // Its row; none once every network has said it is off, which the card above tells.
  const lightningRow = (() => {
    if (enabled.length > 0) {
      return (
        <LightningRow
          accountGroupId={group.id}
          networkNames={enabled.map(({ scopedChain }) => scopedChain.chain.name)}
        />
      )
    }

    if (lightning.some(chain => chain.isPending)) {
      return (
        <UiSkeleton label={t('Loading')} className='gap-0'>
          <UiSkeleton.Rows rows={1} prefix='avatar' hasDescription suffixLines={0} />
        </UiSkeleton>
      )
    }

    if (lightning.some(chain => chain.error)) {
      return <LightningRow accountGroupId={group.id} networkNames={[]} />
    }

    return null
  })()

  // A recovery phrase keeps at least one account.
  const canRemoveAccount = accounts.accountGroups.some(
    other => other.id !== group.id && other.walletId === group.walletId,
  )
  const wallet = listWallets(accounts).find(({ walletId }) => walletId === group.walletId)

  const sheetChange = (sheet: Exclude<OpenSheet, null>) => (isOpen: boolean) =>
    setOpenSheet(isOpen ? sheet : null)

  return (
    <>
      <Stack.Screen
        options={{
          title: group.name,
          headerTitle: () => (
            <UiStackHeaderTitle leading={<AccountAvatar account={group} size={28} />}>
              {group.name}
            </UiStackHeaderTitle>
          ),
        }}
      />
      <UiStackHeaderButton
        sfSymbol='pencil'
        icon={PencilIcon}
        label={t('Rename account')}
        onPress={() => setOpenSheet('rename')}
      />

      <UiPage>
        {!lightningRow && firstOffered && (
          <LightningOffCard
            title={t('Lightning is off')}
            symbol={familyUi(firstOffered.chain.family).nativeSymbol}
            onTurnOn={() => setOpenSheet('lightning')}
          />
        )}

        <ListGroup>
          {lightningRow && (
            <>
              {lightningRow}
              <Separator />
            </>
          )}
          <Link
            href={{ pathname: '/settings/wallet/[walletId]', params: { walletId: group.walletId } }}
            asChild
          >
            <UiListGroupPressableItem>
              <ListGroup.ItemPrefix>
                <UiDebossIcon icon={KeyRoundIcon} />
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Recovery phrase')}</ListGroup.ItemTitle>
                {wallet && (
                  <ListGroup.ItemDescription>
                    {t('Phrase {{number}}', { number: wallet.number })}
                  </ListGroup.ItemDescription>
                )}
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </UiListGroupPressableItem>
          </Link>
        </ListGroup>

        <AccountDapps accountGroupId={group.id} />

        {canRemoveAccount && (
          <UiButtonGhostDanger icon={Trash2Icon} onPress={() => setOpenSheet('remove')}>
            {t('Remove account')}
          </UiButtonGhostDanger>
        )}
      </UiPage>

      <RenameAccountSheet
        accountGroupId={group.id}
        name={group.name}
        isOpen={openSheet === 'rename'}
        onOpenChange={sheetChange('rename')}
      />
      <RemoveAccountSheet
        accountGroupId={group.id}
        name={group.name}
        hasLightning={
          enabled.length > 0 ||
          (lightning.some(chain => chain.isPending || chain.error) ? undefined : false)
        }
        isOpen={openSheet === 'remove'}
        onOpenChange={sheetChange('remove')}
        onRemovingChange={onRemovingChange}
      />
      <TurnOnLightningSheet
        isOpen={openSheet === 'lightning'}
        onOpenChange={sheetChange('lightning')}
        networks={offered}
      />
    </>
  )
}
