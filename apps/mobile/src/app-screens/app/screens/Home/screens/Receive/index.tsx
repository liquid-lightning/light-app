import { useQuery } from '@tanstack/react-query'
import { Button, SkeletonGroup, Tabs } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

import { walletQueries } from '@/api/modules/wallet'
import { AddressPanel } from '@/app-screens/app/screens/Home/components/AddressPanel'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import { useLightning } from '@/common/Lightning/use-lightning'
import { useAppPaddings } from '@/theme/utils'
import { UiEmpty, UiEmptyHeader, UiEmptyTitle } from '@/ui/UiEmpty'
import { UiText } from '@/ui/UiText'

import { LightningPanel } from './components/LightningPanel'

// The address QR code's side: its modules and quiet zone, as `QrSharePanel` draws them.
const QR_SKELETON_SIZE = 252

/**
 * The selected account's addresses to receive on, confidential and explicit,
 * and with Lightning on, a Lightning invoice. The address serves every asset;
 * `assetId` preselects what the invoice asks for, still editable. An asset the
 * wallet does not hold, only the node, opens on the invoice.
 */
export default function Receive() {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const assetId = useAssetIdParam()
  const { accountGroup, chain, scope } = useHome()
  const receiveAddress = useQuery(walletQueries.receiveAddress(scope))
  const walletAssets = useQuery({
    ...walletQueries.portfolio(scope),
    select: snapshot => snapshot.data?.assets,
  }).data
  const isLightningOn = useLightning(scope).isEnabled
  const isLightningOnly =
    assetId !== undefined &&
    walletAssets !== undefined &&
    !walletAssets.some(asset => asset.rawAssetId === assetId)
  // The tab the user picked: 'confidential', 'explicit' or 'lightning'; null until they pick one.
  const [pickedKind, setKind] = useState<string | null>(null)
  const kind = pickedKind ?? (isLightningOnly ? 'lightning' : 'confidential')
  // Lightning turned off under the open tab falls back to the first one.
  const shownKind = kind === 'lightning' && !isLightningOn ? 'confidential' : kind

  const { data } = receiveAddress

  if (!data && receiveAddress.isPending) {
    return (
      <View className='bg-background flex-1'>
        <ScrollView
          scrollEnabled={false}
          contentInsetAdjustmentBehavior='automatic'
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingVertical: 16,
            paddingLeft: appPaddings.left,
            paddingRight: appPaddings.right,
          }}
        >
          <SkeletonGroup className='gap-6' accessibilityLabel={t('Loading the receive address')}>
            <SkeletonGroup.Item className='h-5 w-1/2 rounded-md' />
            <SkeletonGroup.Item className='h-10 rounded-full' />
            <View className='gap-4'>
              <SkeletonGroup.Item className='my-2.5 h-5 w-40 rounded-md' />
              <SkeletonGroup.Item
                className='self-center rounded-lg'
                style={{ width: QR_SKELETON_SIZE, height: QR_SKELETON_SIZE }}
              />
              <SkeletonGroup.Item className='h-5 rounded-md' />
              <View className='flex-row gap-3'>
                <SkeletonGroup.Item className='h-12 flex-1 rounded-full' />
                <SkeletonGroup.Item className='h-12 flex-1 rounded-full' />
              </View>
            </View>
          </SkeletonGroup>
        </ScrollView>
      </View>
    )
  }

  if (!data) {
    return (
      <View className='bg-background flex-1' style={{ paddingHorizontal: appPaddings.left }}>
        <UiEmpty>
          <UiEmptyHeader>
            <UiEmptyTitle>{t("Couldn't derive a receive address. Try again.")}</UiEmptyTitle>
          </UiEmptyHeader>
          <Button onPress={() => void receiveAddress.refetch()}>{t('Try again')}</Button>
        </UiEmpty>
      </View>
    )
  }

  return (
    <View className='bg-background flex-1'>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps='handled'
        contentInsetAdjustmentBehavior='automatic'
        style={{ flex: 1 }}
        contentContainerStyle={{
          gap: 24,
          paddingVertical: 16,
          paddingLeft: appPaddings.left,
          paddingRight: appPaddings.right,
        }}
      >
        <UiText variant='body-medium' className='text-muted'>
          {t('Account: {{account}} • {{network}}', {
            account: accountGroup.name,
            network: chain.name,
          })}
        </UiText>

        <Tabs value={shownKind} onValueChange={setKind} className='gap-6'>
          <Tabs.List>
            <Tabs.Indicator />
            <Tabs.Trigger value='confidential'>
              <Tabs.Label>{t('Confidential')}</Tabs.Label>
            </Tabs.Trigger>
            <Tabs.Trigger value='explicit'>
              <Tabs.Label>{t('Explicit')}</Tabs.Label>
            </Tabs.Trigger>
            {isLightningOn && (
              <Tabs.Trigger value='lightning'>
                <Tabs.Label>{t('Lightning')}</Tabs.Label>
              </Tabs.Trigger>
            )}
          </Tabs.List>
          <Tabs.Content value='confidential'>
            <AddressPanel
              label={t('Confidential address')}
              infoLabel={t('What confidential address is for')}
              hint={t(
                'A private address. Only this wallet can see the amounts and assets sent here. Once a payment arrives, the next unused address takes its place.',
              )}
              address={data.address}
            />
          </Tabs.Content>
          <Tabs.Content value='explicit'>
            <AddressPanel
              label={t('Explicit address')}
              infoLabel={t('What explicit address is for')}
              hint={t(
                'A public address. Anyone can see the amounts and assets sent here. This address never changes.',
              )}
              address={data.explicit}
            />
          </Tabs.Content>
          {isLightningOn && (
            <Tabs.Content value='lightning'>
              <LightningPanel requestedAssetId={assetId} />
            </Tabs.Content>
          )}
        </Tabs>
      </KeyboardAwareScrollView>
    </View>
  )
}
