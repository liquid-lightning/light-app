import { WalletIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { useWalletAmounts } from '@/app-screens/app/screens/Home/screens/Lightning/hooks/use-wallet-amounts'
import { WaysPage } from '@/app-screens/app/screens/Home/screens/Lightning/Node/components/WaysPage'
import { familyUi } from '@/common/chain-families'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

import { NodeStepSkeleton } from '../../components/NodeAssetLoader'

/** Where the money for the node comes from. */
export function ReceiveWays({
  asset: { assetId, symbol, ...asset },
}: {
  asset: LightningDisplayAsset
}) {
  const { t } = useTranslation()
  const { chain, scope } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const wallet = useWalletAmounts(scope)
  const family = familyUi(chain.family)

  if (!wallet.amounts && !wallet.isError) return <NodeStepSkeleton />

  const inWallet = wallet.amounts && (wallet.amounts[assetId] ?? '0')

  return (
    <WaysPage
      title={t('Where from?')}
      description={t('{{symbol}} on your node is used to open channels.', { symbol })}
      ways={[
        {
          icon: WalletIcon,
          title: t('Your wallet'),
          description:
            inWallet === undefined
              ? t("Couldn't load your balances.")
              : t('{{amount}} available', { amount: format(inWallet, { ...asset, symbol }) }),
          href:
            inWallet === '0'
              ? null
              : {
                  pathname: '/lightning/[chainId]/move',
                  params: { chainId: chain.id, assetId, direction: 'in' },
                },
        },
        {
          icon: family.Icon,
          title: t('Another wallet'),
          description: t("To your node's {{family}} address", { family: family.name }),
          href: {
            pathname: '/lightning/[chainId]/node/receive',
            params: { chainId: chain.id, assetId, via: 'address' },
          },
        },
      ]}
    />
  )
}
