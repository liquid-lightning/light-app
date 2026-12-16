import { useQuery } from '@tanstack/react-query'
import { Redirect } from 'expo-router'
import { Button, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/hooks/use-lightning-assets'
import { useLightningRouteChain } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningGuard'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import { AddressPanel } from '@/common/AddressPanel'
import UiEmptyError from '@/ui/UiEmpty/error'
import { UiPage } from '@/ui/UiPage'
import { UiSkeleton } from '@/ui/UiSkeleton'

import { NodeAssetsFailed, NodeAssetsLoader } from '../../components/NodeAssetsLoader'

/** A fresh on-chain address of the node for one asset (light-app `ReceiveSheet`). */
export default function NodeReceive() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Receive on the node')}>
      <NodeAssetsLoader>
        {({ assets, isError, refetch }) => {
          if (assets === undefined && isError) return <NodeAssetsFailed onRetry={refetch} />

          if (assets === undefined) {
            return (
              <UiPage scrollEnabled={false}>
                <UiSkeleton label={t('Loading the node wallet')}>
                  <AddressSkeleton />
                </UiSkeleton>
              </UiPage>
            )
          }

          return <NodeReceiveAsset assets={assets} />
        }}
      </NodeAssetsLoader>
    </LightningScreen>
  )
}

/** An `AddressPanel` while its address loads: its label, QR code, text and two actions. */
function AddressSkeleton() {
  return (
    <View className='gap-4'>
      <UiSkeleton.Line className='w-1/2' />
      <SkeletonGroup.Item className='size-[252px] self-center rounded-xl' />
      <UiSkeleton.Line className='w-3/4 self-center' />
      <View className='flex-row gap-3'>
        <UiSkeleton.Button className='flex-1' />
        <UiSkeleton.Button className='flex-1' />
      </View>
    </View>
  )
}

function NodeReceiveAsset({ assets }: { assets: LightningDisplayAsset[] }) {
  const { chain } = useLightningRouteChain()
  const assetId = useAssetIdParam()
  const asset = assets.find(candidate => candidate.assetId === assetId)
  const native = assets.find(candidate => candidate.isNative)

  if (!asset || !native)
    return (
      <Redirect
        href={{
          pathname: '/lightning/[chainId]/advanced/node-wallet',
          params: { chainId: chain.id },
        }}
      />
    )

  return <NodeReceiveView asset={asset} native={native} />
}

type ViewProps = {
  asset: LightningDisplayAsset
  /** What pays the node's fees. */
  native: LightningDisplayAsset
}

function NodeReceiveView({ asset, native }: ViewProps) {
  const { t } = useTranslation()
  const { scope } = useLightningRouteChain()
  const errorMessage = useLightningErrorMessage()
  // light-app derives an address as the sheet opens; each read derives a new one.
  const address = useQuery(lightningQueries.nodeReceiveAddress(scope, asset.assetId))

  const regenerate = () => void address.refetch()

  return (
    <UiPage
      isKeyboardAware
      footer={
        address.data !== undefined && (
          <Button variant='outline' isDisabled={address.isFetching} onPress={regenerate}>
            <Button.Label>{t('Generate new address')}</Button.Label>
          </Button>
        )
      }
    >
      {(() => {
        if (address.data === undefined && address.isError) {
          return (
            <UiEmptyError
              title={t("Couldn't generate an address")}
              description={errorMessage.ofError(
                address.error,
                t('Something went wrong while asking the node for an address. Try again.'),
              )}
              onRetry={regenerate}
            />
          )
        }
        if (address.data === undefined || address.isFetching) {
          return (
            <UiSkeleton label={t('Generating address…')}>
              <AddressSkeleton />
            </UiSkeleton>
          )
        }

        return (
          <AddressPanel
            label={t('{{symbol}} address on the node', { symbol: asset.symbol })}
            infoLabel={t('What this address is for')}
            hint={
              asset.isNative
                ? t(
                    "The node's Lightning wallet address. {{symbol}} sent here funds channels. A fresh address is generated after each use.",
                    { symbol: asset.symbol },
                  )
                : t(
                    "The node's asset wallet address. It receives any issued asset; {{native}} sent here tops up its fee balance.",
                    { native: native.symbol },
                  )
            }
            address={address.data}
          />
        )
      })()}
    </UiPage>
  )
}
