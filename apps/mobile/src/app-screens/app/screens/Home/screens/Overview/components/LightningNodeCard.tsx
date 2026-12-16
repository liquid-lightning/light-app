import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Alert, Button, Card, ListGroup, Separator } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import type { ScopedChain } from '@/api/modules/wallet'
import { LightningNodeWait } from '@/app-screens/app/components/LightningNodeWait'
import { LightningStatusChip } from '@/app-screens/app/components/LightningStatusChip'
import { useLightningNodeStatus } from '@/app-screens/app/hooks/use-lightning-node-status'
import { isLiveChannel } from '@/app-screens/app/screens/Home/channels'
import { useLightningBalances } from '@/app-screens/app/screens/Home/hooks/use-lightning-balances'
import { useMsatFormat } from '@/app-screens/app/screens/Home/hooks/use-msat-format'
import { UiLucideIcon } from '@/ui/UiIcons/UiLucideIcon'
import UiListGroupPressableItem from '@/ui/UiListGroup/pressable-item'

type Props = {
  /** The network the node runs on, with the account. */
  lightningChain: ScopedChain
  /** Names the network: Lightning is on on more than one. */
  showsNetwork: boolean
}

/**
 * The account's node on one network, at the end of Home once Lightning is
 * enabled there: its state, the wait while it comes up or why it is offline
 * (with a way to reconnect), and its channels, fee balance and advanced tools.
 */
export function LightningNodeCard({ lightningChain: { chain, scope }, showsNetwork }: Props) {
  const { t } = useTranslation()
  const { format } = useMsatFormat()
  const { status: node, failure, reconnect, isReconnecting } = useLightningNodeStatus(scope)
  const isRunning = node?.state === 'on'
  const balances = useLightningBalances(scope, isRunning)
  const channels = useQuery({ ...lightningQueries.channels(scope), enabled: isRunning })
  const liveChannels = channels.data?.open.filter(isLiveChannel)
  const title = showsNetwork
    ? t('Lightning · {{network}}', { network: chain.name })
    : t('Lightning')

  return (
    <Card>
      <Card.Header className='flex-row items-center gap-2'>
        <UiLucideIcon as={ZapIcon} size={18} className='text-accent' />
        <Card.Title className='flex-1'>{title}</Card.Title>
        {node && <LightningStatusChip status={node} />}
      </Card.Header>
      <Card.Body className='gap-3 pt-3'>
        {failure !== null && (
          <Alert status='danger'>
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>{t('Offline')}</Alert.Title>
              <Alert.Description>{failure}</Alert.Description>
            </Alert.Content>
            <Button variant='secondary' size='sm' isDisabled={isReconnecting} onPress={reconnect}>
              {t('Reconnect')}
            </Button>
          </Alert>
        )}
        {node && <LightningNodeWait status={node} />}
        <ListGroup variant='transparent'>
          <Link
            href={{ pathname: '/lightning/[chainId]/channels', params: { chainId: chain.id } }}
            asChild
          >
            <UiListGroupPressableItem>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Channels')}</ListGroup.ItemTitle>
                {liveChannels && (
                  <ListGroup.ItemDescription>
                    {t('{{count}} channel', { count: liveChannels.length })}
                  </ListGroup.ItemDescription>
                )}
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </UiListGroupPressableItem>
          </Link>
          <Separator />
          <Link
            href={{ pathname: '/lightning/[chainId]/fee-balance', params: { chainId: chain.id } }}
            asChild
          >
            <UiListGroupPressableItem>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Fee balance')}</ListGroup.ItemTitle>
                {balances.native && balances.feeBalance !== undefined && (
                  <ListGroup.ItemDescription>
                    {format(balances.feeBalance, balances.native)}
                  </ListGroup.ItemDescription>
                )}
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </UiListGroupPressableItem>
          </Link>
          <Separator />
          <Link
            href={{ pathname: '/lightning/[chainId]/advanced', params: { chainId: chain.id } }}
            asChild
          >
            <UiListGroupPressableItem>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Advanced')}</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>
                  {t('Node wallet, invoices, UTXOs, history, route check, node info')}
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </UiListGroupPressableItem>
          </Link>
        </ListGroup>
      </Card.Body>
    </Card>
  )
}
