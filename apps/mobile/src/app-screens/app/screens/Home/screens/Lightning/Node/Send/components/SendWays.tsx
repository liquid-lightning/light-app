import type { Msat } from '@repo/wallet-core'
import { BookUserIcon, WalletIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { useLightningRouteChain } from '@/app-screens/app/components/LightningRouteGuard'
import { WaysPage } from '@/app-screens/app/screens/Home/screens/Lightning/Node/components/WaysPage'
import { familyUi } from '@/common/chain-families'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

type Props = {
  asset: LightningDisplayAsset
  /** What can go back to the wallet. */
  free: Msat
  /** What can go to an address. */
  sendable: Msat
}

/** Where the node's money goes. */
export function SendWays({ asset, free, sendable }: Props) {
  const { t } = useTranslation()
  const { chain } = useLightningRouteChain()
  const { format } = useMsatFormat()
  const { assetId } = asset

  return (
    <WaysPage
      title={t('Where to?')}
      description={t('Free on your node: {{amount}}', { amount: format(free, asset) })}
      ways={[
        {
          icon: WalletIcon,
          title: t('Your wallet'),
          description: t('Move it back to your balance'),
          href:
            free === '0'
              ? null
              : {
                  pathname: '/lightning/[chainId]/move',
                  params: { chainId: chain.id, assetId, direction: 'out' },
                },
        },
        {
          icon: BookUserIcon,
          title: t('Another address'),
          description: t('Any {{family}} address', { family: familyUi(chain.family).name }),
          href:
            sendable === '0'
              ? null
              : {
                  pathname: '/lightning/[chainId]/node/send',
                  params: { chainId: chain.id, assetId, via: 'address' },
                },
        },
      ]}
    />
  )
}
