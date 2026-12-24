import { type ChainRecord, isTestChain } from '@repo/wallet-core'
import { Link } from 'expo-router'
import { Button, ListGroup, Separator } from 'heroui-native'
import { PlusIcon } from 'lucide-react-native'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { inNetworkOrder } from '@/app-screens/app/hooks/use-lightning-chains'
import { chainServerHost } from '@/common/chain-families'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'
import UiListGroupSection from '@/ui/UiListGroup/section'

import { ChainsLoader } from '../components/ChainsLoader'
import { ProtocolSheet } from './components/ProtocolSheet'

/** Every network of the wallet with the server it is read from, and the way to add one. */
export default function NetworkList() {
  const { t } = useTranslation()
  const [isAdding, setIsAdding] = useState(false)

  return (
    <>
      <ChainsLoader>
        {({ chains }) => {
          const inOrder = inNetworkOrder(chains)

          return (
            <>
              <NetworkSection
                title={t('Mainnet')}
                chains={inOrder.filter(({ id }) => !isTestChain(id))}
              />
              <NetworkSection
                title={t('Testnet')}
                chains={inOrder.filter(({ id }) => isTestChain(id))}
              />
              <Button variant='ghost' onPress={() => setIsAdding(true)}>
                <UiLucideIcon as={PlusIcon} size={18} className='text-foreground' />
                <Button.Label>{t('Add network')}</Button.Label>
              </Button>
            </>
          )
        }}
      </ChainsLoader>
      <ProtocolSheet isOpen={isAdding} onOpenChange={setIsAdding} />
    </>
  )
}

function NetworkSection({ title, chains }: { title: string; chains: ChainRecord[] }) {
  return (
    <UiListGroupSection title={title}>
      {chains.map((chain, index) => (
        <Fragment key={chain.id}>
          {index > 0 && <Separator />}
          <Link
            href={{ pathname: '/settings/networks/[chainId]', params: { chainId: chain.id } }}
            asChild
          >
            <UiListGroupPressableItem>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle numberOfLines={1}>{chain.name}</ListGroup.ItemTitle>
                <ListGroup.ItemDescription numberOfLines={1}>
                  {chainServerHost(chain)}
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </UiListGroupPressableItem>
          </Link>
        </Fragment>
      ))}
    </UiListGroupSection>
  )
}
