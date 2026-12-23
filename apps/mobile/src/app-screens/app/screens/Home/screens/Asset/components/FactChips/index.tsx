import type { Holding } from '@repo/wallet-core'
import {
  BadgeCheckIcon,
  Building2Icon,
  CoinsIcon,
  NetworkIcon,
  RulerIcon,
  TriangleAlertIcon,
} from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import type { ScopedChain } from '@/api/modules/wallet'
import { positionOf } from '@/app-screens/app/screens/Home/holdings'
import { assetIssuer, familyUi, isListedAsset, shownAssetId } from '@/common/chain-families'
import { useFormatUnits } from '@/common/use-format-units'

import { AssetIdWell } from './components/AssetIdWell'
import { type Fact, FactChip } from './components/FactChip'

type Props = {
  /** The network the asset is on, with the account. */
  scopedChain: ScopedChain
  holding: Holding
}

/**
 * What the asset is, one pill per fact: listed in its family's registry or not (the unlisted
 * one's popover shows the full ID to check), its issuer, its network (dashed on a test network),
 * native to it, and its decimals. Each opens a popover that explains it.
 */
export function FactChips({ scopedChain, holding }: Props) {
  const { t } = useTranslation()
  const formatUnits = useFormatUnits()
  const { chain } = scopedChain
  const family = familyUi(chain.family).name
  const onchain = positionOf(holding, 'onchain')
  // Only the wallet's entry tells; an asset only the node holds claims nothing either way.
  const isListed = onchain !== undefined && isListedAsset(onchain.asset)
  const isUnlisted = onchain !== undefined && !isListed
  // A family that tells assets apart by id lists them in a registry; one whose coin is its only
  // asset (Bitcoin) has no registry to be listed in.
  const assetIdText = shownAssetId(chain, holding.assetId)
  const issuer = onchain === undefined ? null : assetIssuer(onchain.asset)

  const facts: Fact[] = []

  if (isListed && assetIdText !== null) {
    facts.push({
      key: 'listed',
      icon: BadgeCheckIcon,
      iconClassName: 'text-success',
      label: t('Listed'),
      title: t('Listed in the {{family}} registry', { family }),
      description: t(
        'Its name, symbol and decimals come from the public registry, so this is the asset it claims to be.',
      ),
    })
  }

  // Its name proves nothing: the full ID is what to compare with whoever sent it.
  if (isUnlisted && assetIdText !== null) {
    facts.push({
      key: 'unlisted',
      icon: TriangleAlertIcon,
      iconClassName: 'text-warning',
      label: t('Unlisted'),
      title: t('Not in the {{family}} registry', { family }),
      description: t(
        'Anyone can issue an asset under any name. Check this ID with whoever sent it.',
      ),
      detail: <AssetIdWell assetId={assetIdText} />,
    })
  }

  if (issuer !== null) {
    facts.push({
      key: 'issuer',
      icon: Building2Icon,
      iconClassName: 'text-foreground',
      label: issuer,
      title: t('Issued by {{issuer}}', { issuer }),
      description: t(
        'The {{family}} registry ties this asset to {{issuer}}: its issuer proved it controls that domain.',
        { family, issuer },
      ),
    })
  }

  // Every family names its main network's kind `mainnet`; any other kind (testnet, signet, a
  // custom regtest) is a network for trying things out.
  const isTest = chain.settings.network !== 'mainnet'

  facts.push({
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
  })

  if (holding.isNative) {
    facts.push({
      key: 'native',
      icon: CoinsIcon,
      iconClassName: 'text-foreground',
      label: t('Native'),
      title: t('Native asset'),
      description: t("{{symbol}} is the network's own asset, the one its fees are paid in.", {
        symbol: holding.symbol,
      }),
    })
  }

  facts.push(
    isUnlisted
      ? {
          key: 'decimals',
          icon: RulerIcon,
          iconClassName: 'text-foreground',
          label: t('Decimals unknown'),
          title: t('Decimals unknown'),
          description: t('No verified registry entry. The amount is in raw units.'),
        }
      : {
          key: 'decimals',
          icon: RulerIcon,
          iconClassName: 'text-foreground',
          label: t('{{decimals}} decimals', { decimals: holding.decimals }),
          title: t('{{decimals}} decimal places', { decimals: holding.decimals }),
          description: t(
            'Amounts go down to {{smallest}} {{symbol}}, the smallest unit this asset counts.',
            { smallest: formatUnits('1', holding.decimals), symbol: holding.symbol },
          ),
        },
  )

  return (
    <View className='flex-row flex-wrap gap-2'>
      {facts.map(fact => (
        <FactChip key={fact.key} fact={fact} />
      ))}
    </View>
  )
}
