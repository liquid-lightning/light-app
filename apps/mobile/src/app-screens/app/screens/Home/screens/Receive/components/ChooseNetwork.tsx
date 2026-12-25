import type { Holding, Msat } from '@repo/wallet-core'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import type { ScopedChain } from '@/api/modules/wallet'
import { type Way, WaysPage } from '@/app-screens/app/screens/Home/components/WaysPage'
import { displayAssetOf } from '@/app-screens/app/screens/Home/holdings'
import { familyUi } from '@/common/chain-families'
import { useMsatFormat } from '@/common/lightning/use-msat-format'

type Props = {
  scopedChain: ScopedChain
  holding: Holding
  /** The most the asset's channels can take in; null without a channel that can. */
  canReceive: Msat | null
}

/** Over which network the asset comes in: the sender has to use the same one. */
export function ChooseNetwork({ scopedChain: { chain }, holding, canReceive }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const { assetId, symbol } = holding

  const lightning = ((): Way => {
    if (canReceive === null) {
      return {
        icon: ZapIcon,
        title: t('Lightning'),
        description: t('Open a channel to receive {{symbol}} over Lightning', { symbol }),
        href: {
          pathname: '/lightning/[chainId]/open-channel',
          params: { chainId: chain.id, assetId },
        },
      }
    }

    return {
      icon: ZapIcon,
      isActive: true,
      title: t('Lightning'),
      description: t('Receive up to {{amount}} with an invoice', {
        amount: format(canReceive, displayAssetOf(holding)),
      }),
      href: { pathname: '/receive', params: { assetId, via: 'lightning' } },
    }
  })()

  return (
    <WaysPage
      title={t('Choose a network')}
      description={t('Use the same network as the sender.')}
      ways={[
        {
          icon: familyUi(chain.family).Icon,
          title: chain.name,
          description: t('Receive to an address'),
          href: { pathname: '/receive', params: { assetId, via: 'address' } },
        },
        lightning,
      ]}
    />
  )
}
