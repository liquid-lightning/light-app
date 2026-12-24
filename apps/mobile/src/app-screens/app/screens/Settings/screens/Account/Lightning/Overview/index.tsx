import { Link, Redirect, Stack } from 'expo-router'
import { ListGroup, Separator, SkeletonGroup } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useWalletSelection } from '@/api/modules/wallet'
import { CustodySheet } from '@/app-screens/app/components/CustodySheet'
import { useLightning } from '@/app-screens/app/hooks/use-lightning'
import { useAccountLightningChain } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/components/AccountLightningChainGuard'
import UiEmptyError from '@/ui/UiEmpty/error'
import UiListGroupValueItem from '@/ui/UiListGroup/value-item'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiStackHeaderTitle } from '@/ui/UiStackHeaderTitle'

import { NodeState } from './components/NodeState'

/**
 * An account's Lightning on one network: its node, who holds it, and the way to the node's
 * advanced tools. Where it is not on, the page leads back to the list, which turns it on.
 */
export default function AccountLightning() {
  const { t } = useTranslation()
  const { chain, scope } = useAccountLightningChain()
  const { accountGroups } = useWalletSelection()
  const lightning = useLightning(scope)
  const [isCustodyOpen, setIsCustodyOpen] = useState(false)
  const account = accountGroups.find(group => group.id === scope.accountGroupId)

  return (
    <>
      <Stack.Screen
        options={{
          title: t('Lightning'),
          headerTitle: () => (
            <UiStackHeaderTitle
              subtitle={
                account && t('{{name}} · {{network}}', { name: account.name, network: chain.name })
              }
            >
              {t('Lightning')}
            </UiStackHeaderTitle>
          ),
        }}
      />
      {(() => {
        if (lightning.isPending) {
          return (
            <UiPage scrollEnabled={false}>
              <UiSkeleton label={t('Loading')}>
                <SkeletonGroup.Item className='h-28 w-full rounded-3xl' />
                <UiSkeleton.List rows={2} suffixLines={0} hasSeparators />
              </UiSkeleton>
            </UiPage>
          )
        }

        // Not knowing whether it is on must not lead away.
        if (lightning.error) {
          return (
            <UiPage isCentered>
              <UiEmptyError title={t("Couldn't load Lightning")} onRetry={lightning.retry} />
            </UiPage>
          )
        }

        if (!lightning.isEnabled) {
          return (
            <Redirect
              href={{
                pathname: '/settings/account/[accountGroupId]/lightning',
                params: { accountGroupId: scope.accountGroupId },
              }}
            />
          )
        }

        return (
          <UiPage>
            <NodeState scope={scope} />
            <ListGroup>
              <UiListGroupValueItem title={t('Custody')} onPress={() => setIsCustodyOpen(true)} />
              <Separator />
              <Link
                href={{
                  pathname: '/settings/account/[accountGroupId]/lightning/[chainId]/advanced',
                  params: { accountGroupId: scope.accountGroupId, chainId: scope.chainId },
                }}
                asChild
              >
                <UiListGroupValueItem title={t('Advanced')} />
              </Link>
            </ListGroup>
            <CustodySheet isOpen={isCustodyOpen} onOpenChange={setIsCustodyOpen} />
          </UiPage>
        )
      })()}
    </>
  )
}
