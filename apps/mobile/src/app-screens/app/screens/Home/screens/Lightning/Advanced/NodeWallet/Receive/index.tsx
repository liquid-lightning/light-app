import { useQuery } from '@tanstack/react-query'
import { Redirect } from 'expo-router'
import { Button, SkeletonGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningQueries } from '@/api/modules/lightning'
import { AddressPanel } from '@/app-screens/app/screens/Home/components/AddressPanel'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { PageFrame } from '@/app-screens/app/screens/Home/components/PageFrame'
import { useAssetIdParam } from '@/app-screens/app/screens/Home/hooks/use-asset-id-param'
import type { LightningDisplayAsset } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-assets'
import { LightningScreen } from '@/app-screens/app/screens/Home/screens/Lightning/components/LightningScreen'
import {
  RegionFailed,
  RegionLoading,
  SkeletonButton,
  SkeletonLine,
} from '@/app-screens/app/screens/Home/screens/Lightning/components/RegionStates'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'

import { NodeAssetsLoader } from '../../components/NodeAssetsLoader'

/** A fresh on-chain address of the node for one asset (light-app `ReceiveSheet`). */
export default function NodeReceive() {
  const { t } = useTranslation()

  return (
    <LightningScreen title={t('Receive on the node')}>
      <NodeAssetsLoader skeleton={<AddressSkeleton />}>
        {assets => <NodeReceiveAsset assets={assets} />}
      </NodeAssetsLoader>
    </LightningScreen>
  )
}

/** An `AddressPanel` while its address loads: its label, QR code, text and two actions. */
function AddressSkeleton() {
  return (
    <View className='gap-4'>
      <SkeletonLine className='w-1/2' />
      <SkeletonGroup.Item className='size-[252px] self-center rounded-xl' />
      <SkeletonLine className='w-3/4 self-center' />
      <View className='flex-row gap-3'>
        <SkeletonButton className='flex-1' />
        <SkeletonButton className='flex-1' />
      </View>
    </View>
  )
}

function NodeReceiveAsset({ assets }: { assets: LightningDisplayAsset[] }) {
  const rawAssetId = useAssetIdParam()
  const asset = assets.find(candidate => candidate.rawAssetId === rawAssetId)
  const native = assets.find(candidate => candidate.isNative)

  if (!asset || !native) return <Redirect href='/lightning/advanced/node-wallet' />

  return <NodeReceiveView asset={asset} native={native} />
}

type ViewProps = {
  asset: LightningDisplayAsset
  /** What pays the node's fees. */
  native: LightningDisplayAsset
}

function NodeReceiveView({ asset, native }: ViewProps) {
  const { t } = useTranslation()
  const { scope } = useHome()
  const errorMessage = useLightningErrorMessage()
  // light-app derives an address as the sheet opens; each read derives a new one.
  const address = useQuery(lightningQueries.nodeReceiveAddress(scope, asset.rawAssetId))

  const regenerate = () => void address.refetch()

  return (
    <PageFrame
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
            <RegionFailed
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
            <RegionLoading label={t('Generating address…')}>
              <AddressSkeleton />
            </RegionLoading>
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
    </PageFrame>
  )
}
