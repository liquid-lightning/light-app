import { type Holding, isTestChain } from '@repo/wallet-core'
import {
  BadgeCheckIcon,
  Building2Icon,
  CheckIcon,
  CoinsIcon,
  NetworkIcon,
  TriangleAlertIcon,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { trustOf } from '@/app-screens/app/screens/Home/asset-trust'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { assetIssuer, familyUi } from '@/common/chain-families'

import { type Fact, FactChip } from './components/FactChip'

type Props = {
  /** The network the facts are read on, with the account. */
  scopedChain: ScopedChain
  holding: Holding
  /** Names the network: left out where the token is on several. */
  showsNetwork: boolean
}

/**
 * What the asset is, one pill per fact: the network's own coin, or what vouches for an issued one
 * (the app's list, only the registry, or nothing); its issuer; its network, dashed on a test one.
 * Each opens a popover that explains it.
 */
export function FactChips({ scopedChain, holding, showsNetwork }: Props) {
  const { t } = useTranslation()
  const { chain } = scopedChain
  const family = familyUi(chain.family).name
  const onchain = positionOf(holding, 'onchain')
  const issuer = onchain === undefined ? null : assetIssuer(onchain.asset)
  const isTest = isTestChain(chain.id)

  const trust = ((): Fact | null => {
    if (holding.isNative) {
      return {
        key: 'trust',
        icon: CoinsIcon,
        iconClassName: 'text-foreground',
        label: t('Native'),
        title: t('Native asset'),
        description: t("{{symbol}} is the network's own asset, the one its fees are paid in.", {
          symbol: holding.symbol,
        }),
      }
    }

    switch (trustOf(holding)) {
      case 'known':
        return {
          key: 'trust',
          icon: BadgeCheckIcon,
          iconClassName: 'text-success',
          label: t('Verified'),
          title: t('Verified asset'),
          description: t("Its asset ID is on this app's own list of known assets."),
        }
      case 'listed':
        return {
          key: 'trust',
          icon: CheckIcon,
          iconClassName: 'text-foreground',
          label: t('Listed'),
          title: t('Listed in the {{family}} registry', { family }),
          description: t(
            'Its name, symbol and decimals come from the public registry. Any issuer with a website can be listed there.',
          ),
        }
      // Its name proves nothing: the full ID on the page is what to compare with whoever sent it.
      case 'unlisted':
        return {
          key: 'trust',
          icon: TriangleAlertIcon,
          iconClassName: 'text-warning',
          label: t('Unlisted'),
          title: t('Not in the {{family}} registry', { family }),
          description: t(
            'Anyone can issue an asset under any name. Check its ID with whoever sent it.',
          ),
        }
      case null:
        return null
    }
  })()

  const facts: Fact[] = [
    ...(trust ? [trust] : []),
    ...(issuer === null
      ? []
      : [
          {
            key: 'issuer',
            icon: Building2Icon,
            iconClassName: 'text-foreground',
            label: issuer,
            title: t('Issued by {{issuer}}', { issuer }),
            description: t(
              'The {{family}} registry ties this asset to {{issuer}}: its issuer proved it controls that domain.',
              { family, issuer },
            ),
          },
        ]),
    ...(showsNetwork
      ? [
          {
            key: 'network',
            icon: NetworkIcon,
            iconClassName: 'text-muted',
            label: chain.name,
            title: chain.name,
            description: isTest
              ? t(
                  'A network for trying things out. Its coins have no value and never move to the main network.',
                )
              : t('The main {{family}} network, where coins have real value.', { family }),
            isDashed: isTest,
          },
        ]
      : []),
  ]

  return (
    <View className='flex-row flex-wrap gap-2'>
      {facts.map(fact => (
        <FactChip key={fact.key} fact={fact} />
      ))}
    </View>
  )
}
