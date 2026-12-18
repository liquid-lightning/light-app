import { Link } from 'expo-router'
import { Button, ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { LightningScreen } from '@/app-screens/app/components/LightningScreen'
import { useLightningBalances } from '@/app-screens/app/hooks/use-lightning-balances'
import { MsatAmount } from '@/app-screens/app/screens/Settings/screens/Account/Lightning/Advanced/components/MsatAmount'
import UiAvatarInitial from '@/ui/UiAvatar/initial'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'
import { UiText } from '@/ui/UiText'

/** The node's own on-chain wallets, one asset at a time: what it holds, receive and send. */
export default function NodeWallet() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Node wallet')}>
      <NodeWalletView />
    </LightningScreen>
  )
}

function NodeWalletView() {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const balances = useLightningBalances(scope, true)
  const { rows, native } = balances

  return (
    <UiPage isKeyboardAware onRefresh={balances.refetch}>
      {native && (
        <UiText variant='body-medium' className='text-muted'>
          {t(
            'On-chain funds on the node: {{symbol}} in its Lightning wallet, issued assets in its asset wallet. They pay for channels and fees, and can be sent to any address.',
            { symbol: native.symbol },
          )}
        </UiText>
      )}
      {(() => {
        if (!rows) {
          if (balances.isError) {
            return (
              <UiEmptyError
                title={t("Couldn't load the node wallet")}
                description={t('Something went wrong while reading the node. Try again.')}
                onRetry={() => void balances.refetch()}
              />
            )
          }

          return (
            <UiSkeleton label={t('Loading the node wallet')}>
              {/* The native asset and one issued asset, each with its two actions. */}
              {[0, 1].map(index => (
                <View key={index} className='gap-3'>
                  <UiSkeleton.List rows={1} prefix='avatar' hasDescription />
                  <View className='flex-row gap-3'>
                    <UiSkeleton.Button className='flex-1' />
                    <UiSkeleton.Button className='flex-1' />
                  </View>
                </View>
              ))}
            </UiSkeleton>
          )
        }

        const walletLabel = (isNative: boolean) => {
          if (isNative) return t('Lightning wallet')

          return t('Asset wallet')
        }

        // The native asset first, then the assets in the provider's order.
        return rows.map(({ asset, onNode }) => (
          <View key={asset.assetId} className='gap-3'>
            <ListGroup>
              <ListGroup.Item>
                <ListGroup.ItemPrefix>
                  <UiAvatarInitial size='sm' name={asset.symbol} />
                </ListGroup.ItemPrefix>
                <ListGroup.ItemContent>
                  <ListGroup.ItemTitle numberOfLines={1}>{asset.symbol}</ListGroup.ItemTitle>
                  <ListGroup.ItemDescription numberOfLines={1}>
                    {walletLabel(asset.isNative)}
                  </ListGroup.ItemDescription>
                </ListGroup.ItemContent>
                <ListGroup.ItemSuffix>
                  <MsatAmount msat={onNode} asset={asset} variant='body-medium' />
                </ListGroup.ItemSuffix>
              </ListGroup.Item>
            </ListGroup>
            <View className='flex-row gap-3'>
              <Link
                href={{
                  pathname:
                    '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet/receive',
                  params: {
                    accountGroupId: scope.accountGroupId,
                    chainId: chain.id,
                    assetId: asset.assetId,
                  },
                }}
                asChild
              >
                <Button variant='secondary' className='flex-1'>
                  <Button.Label>{t('Receive')}</Button.Label>
                </Button>
              </Link>
              <Link
                href={{
                  pathname:
                    '/settings/account/[accountGroupId]/lightning/[chainId]/advanced/node-wallet/send',
                  params: {
                    accountGroupId: scope.accountGroupId,
                    chainId: chain.id,
                    assetId: asset.assetId,
                  },
                }}
                asChild
              >
                <Button variant='secondary' className='flex-1'>
                  <Button.Label>{t('Send')}</Button.Label>
                </Button>
              </Link>
            </View>
          </View>
        ))
      })()}
    </UiPage>
  )
}
