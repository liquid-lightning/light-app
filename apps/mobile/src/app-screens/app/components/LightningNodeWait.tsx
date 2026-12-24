import type { LightningStatus } from '@repo/wallet-core'
import { Alert, Spinner } from 'heroui-native'

import { isNodeWait, type NodeWaitStatus, useNodeWait } from '@/app-screens/app/hooks/use-node-wait'

type Props = {
  status: LightningStatus
}

/**
 * light-app's "please wait" pill (`AppRoot.kt:249-322`) while the node comes
 * up, as a status banner: what is happening, a hint, and how long it has
 * taken. Nothing in any other state. The caller places it.
 */
export function LightningNodeWait({ status }: Props) {
  if (!isNodeWait(status)) return null

  return <NodeWait status={status} />
}

function NodeWait({ status }: { status: NodeWaitStatus }) {
  const { title, hint } = useNodeWait(status)

  return (
    <Alert status='accent' accessibilityRole='progressbar'>
      <Alert.Indicator>
        <Spinner size='sm' />
      </Alert.Indicator>
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        <Alert.Description>{hint}</Alert.Description>
      </Alert.Content>
    </Alert>
  )
}
