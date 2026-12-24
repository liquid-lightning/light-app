import type { ConnectedDappView } from '@repo/wallet-core'
import { type Href, Link } from 'expo-router'
import { ListGroup } from 'heroui-native'
import { useTranslation } from 'react-i18next'

import { DappAvatar } from '@/common/DappAvatar'
import { dappHost, dappName } from '@/common/DappRequesterIdentity'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Props = {
  dapp: ConnectedDappView
  href: Href
  /** How many networks it is on, after its site. */
  showsNetworks?: boolean
}

/** One connected dapp in a list, opening its page. */
export function DappRow({ dapp, href, showsNetworks = false }: Props) {
  const { t } = useTranslation()
  const host = dappHost(dapp.requester)
  const networks = showsNetworks && t('{{count}} network', { count: dapp.chains.length })
  const description = [host, networks].filter(Boolean).join(' · ')

  return (
    <Link href={href} asChild>
      <UiListGroupPressableItem>
        <ListGroup.ItemPrefix>
          <DappAvatar requester={dapp.requester} />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle numberOfLines={1}>{dappName(dapp.requester, t)}</ListGroup.ItemTitle>
          {description !== '' && (
            <ListGroup.ItemDescription numberOfLines={1}>{description}</ListGroup.ItemDescription>
          )}
        </ListGroup.ItemContent>
        <ListGroup.ItemSuffix />
      </UiListGroupPressableItem>
    </Link>
  )
}
