import { useQuery } from '@tanstack/react-query'
import { Link } from 'expo-router'
import { Alert, Button, Card, ListGroup, Separator } from 'heroui-native'
import { ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { lightningQueries } from '@/api/modules/lightning'
import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { isLiveChannel } from '@/app-screens/app/screens/Home/lightning/channels'
import { useLightningBalances } from '@/app-screens/app/screens/Home/lightning/hooks/use-lightning-balances'
import { useMsatFormat } from '@/app-screens/app/screens/Home/lightning/hooks/use-msat-format'
import { LightningNodeWait } from '@/common/Lightning/LightningNodeWait'
import { LightningStatusChip } from '@/common/Lightning/LightningStatusChip'
import { useLightningNodeStatus } from '@/common/Lightning/use-lightning-node-status'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'

/**
 * The account's node, at the end of Home once Lightning is enabled: its
 * state, the wait while it comes up or why it is offline (with a way to
 * reconnect), and its channels, fee balance and advanced tools.
 */
export function LightningNodeCard() {
  const { t } = useTranslation()
  const { scope } = useHome()
  const { format } = useMsatFormat()
  const { status: node, failure, reconnect, isReconnecting } = useLightningNodeStatus(scope)
  const isRunning = node?.state === 'on'
  const balances = useLightningBalances(scope, isRunning)
  const channels = useQuery({ ...lightningQueries.channels(scope), enabled: isRunning })
  const liveChannels = channels.data?.open.filter(isLiveChannel)

  return (
    <Card>
      <Card.Header className='flex-row items-center gap-2'>
        <UiLucideIcon as={ZapIcon} size={18} className='text-accent' />
        <Card.Title className='flex-1'>{t('Lightning')}</Card.Title>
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
          <Link href='/lightning/channels' asChild>
            <ListGroup.Item>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Channels')}</ListGroup.ItemTitle>
                {liveChannels && (
                  <ListGroup.ItemDescription>
                    {t('{{count}} channel', { count: liveChannels.length })}
                  </ListGroup.ItemDescription>
                )}
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </Link>
          <Separator />
          <Link href='/lightning/fee-balance' asChild>
            <ListGroup.Item>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Fee balance')}</ListGroup.ItemTitle>
                {balances.native && balances.feeBalance !== undefined && (
                  <ListGroup.ItemDescription>
                    {format(balances.feeBalance, balances.native)}
                  </ListGroup.ItemDescription>
                )}
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </Link>
          <Separator />
          <Link href='/lightning/advanced' asChild>
            <ListGroup.Item>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>{t('Advanced')}</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>
                  {t('Node wallet, invoices, UTXOs, history, route check, node info')}
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix />
            </ListGroup.Item>
          </Link>
        </ListGroup>
      </Card.Body>
    </Card>
  )
}
