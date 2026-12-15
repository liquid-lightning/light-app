import { Redirect, Stack } from 'expo-router'
import { Alert, Button, Spinner, Surface } from 'heroui-native'
import { type PropsWithChildren, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useHome } from '@/app-screens/app/screens/Home/components/HomeProvider'
import { LightningNodeWait } from '@/common/Lightning/LightningNodeWait'
import { useLightning } from '@/common/Lightning/use-lightning'
import {
  type LightningNodeStatus,
  useLightningNodeStatus,
} from '@/common/Lightning/use-lightning-node-status'
import { useAppPaddings } from '@/theme/utils'

import { RegionFailed } from './RegionStates'

type Props = PropsWithChildren<{
  title: string
  headerRight?: () => ReactNode
  /** The faucet: test networks only. */
  requiresTestNetwork?: boolean
}>

/**
 * A Lightning page that works the running node: its title, shown at once, and
 * the node's gate its content waits behind. The route layout already keeps
 * Lightning hidden unless the account enabled it.
 */
export function LightningScreen({ title, headerRight, requiresTestNetwork, children }: Props) {
  return (
    <>
      <Stack.Screen options={{ title, headerRight }} />
      <NodeGate requiresTestNetwork={requiresTestNetwork}>{children}</NodeGate>
    </>
  )
}

type GateProps = PropsWithChildren<{ requiresTestNetwork?: boolean }>

/**
 * An entry gate: until the node first runs, the node's wait (or why it is
 * offline, with a reconnect) takes the page. Once the content has mounted it
 * stays mounted whatever the node does next, since a flow holds a move's
 * draft and key; the node's state then shows as a banner above it.
 */
function NodeGate({ requiresTestNetwork = false, children }: GateProps) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()
  const { scope } = useHome()
  const lightning = useLightning(scope)
  const node = useLightningNodeStatus(scope)
  const isRunning = node.status?.state === 'on'
  const [hasEntered, setHasEntered] = useState(isRunning)

  // Latched while rendering: the first time the node runs, the content mounts for good.
  if (isRunning && !hasEntered) setHasEntered(true)

  if (requiresTestNetwork && lightning.availability && !lightning.isTestNetwork) {
    return <Redirect href='/' />
  }

  if (hasEntered || isRunning) {
    return (
      <View className='bg-background flex-1'>
        <NodeBanner node={node} />
        {children}
      </View>
    )
  }

  return (
    <View
      className='bg-background flex-1 justify-center'
      style={{ paddingHorizontal: appPaddings.left }}
    >
      {(() => {
        if (node.failure !== null) {
          return (
            <RegionFailed
              title={t('Offline')}
              description={node.failure}
              onRetry={node.reconnect}
              retryLabel={t('Reconnect')}
              isRetrying={node.isReconnecting}
            />
          )
        }
        if (node.status) {
          return (
            <View className='items-center'>
              <LightningNodeWait status={node.status} />
            </View>
          )
        }

        return <Spinner size='lg' className='self-center' />
      })()}
    </View>
  )
}

/** The node's state above a mounted page while it is not running: coming up, or offline. */
function NodeBanner({ node }: { node: LightningNodeStatus }) {
  const { t } = useTranslation()
  const appPaddings = useAppPaddings()

  if (node.status?.state === 'on') return null

  return (
    <View className='pt-2' style={{ paddingHorizontal: appPaddings.left }}>
      {(() => {
        if (node.failure !== null) {
          return (
            <Alert status='danger'>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{t('Offline')}</Alert.Title>
                <Alert.Description>{node.failure}</Alert.Description>
              </Alert.Content>
              <Button
                variant='secondary'
                size='sm'
                isDisabled={node.isReconnecting}
                onPress={node.reconnect}
              >
                {t('Reconnect')}
              </Button>
            </Alert>
          )
        }
        if (node.status) {
          return (
            <Surface className='p-3'>
              <LightningNodeWait status={node.status} />
            </Surface>
          )
        }

        return null
      })()}
    </View>
  )
}
