import type { LightningScope } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Card, Spinner } from 'heroui-native'
import { RefreshCwIcon, ZapIcon } from 'lucide-react-native'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations } from '@/api/modules/lightning'
import { useConfirmLocalAuth } from '@/app-screens/app/hooks/use-confirm-local-auth'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { useLightningNodeStatus } from '@/app-screens/app/hooks/use-lightning-node-status'
import { isNodeWait, type NodeWaitStatus, useNodeWait } from '@/app-screens/app/hooks/use-node-wait'
import { DangerConfirmSheet } from '@/common/DangerConfirmSheet'
import { emitter } from '@/core'
import UiButtonGhostDanger from '@/ui/UiButton/ghost-danger'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiDebossIcon } from '@/ui/UiDebossIcon'
import { UiText } from '@/ui/UiText'

/**
 * The enabled node's state, read actively (this page is where the user looks at the node), and
 * light-app's reconnect while it is offline. A node the service lost (`failed: node-failed`)
 * offers "Delete and create a new node" (plan §5.3).
 */
export function NodeState({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const { status, failure, reconnect, isReconnecting } = useLightningNodeStatus(scope)
  const isLost = status?.state === 'failed' && status.code === 'node-failed'

  if (isLost) {
    return (
      <>
        <StateCard
          mark={<ZapMark tone='danger' />}
          title={t('Node stopped working')}
          body={t(
            'The service lost your node and the funds on it. You can create a new, empty node.',
          )}
        />
        <View className='gap-3'>
          <UiButtonPending
            size='lg'
            variant='tertiary'
            isPending={isReconnecting}
            onPress={reconnect}
          >
            {t('Reconnect')}
          </UiButtonPending>
          <RecreateNode scope={scope} />
        </View>
      </>
    )
  }

  // Offline, or the first read failed: why, and the reconnect.
  if (failure !== null) {
    return (
      <>
        <StateCard mark={<ZapMark tone='danger' />} title={t('Offline')} body={failure} />
        <UiButtonPending size='lg' isPending={isReconnecting} onPress={reconnect}>
          {t('Reconnect')}
        </UiButtonPending>
      </>
    )
  }

  if (status && isNodeWait(status)) return <WaitCard status={status} />

  if (status?.state === 'asleep') {
    return (
      <StateCard
        mark={<ZapMark tone='muted' />}
        title={t('Idle')}
        body={t('Your node is idle. It wakes when you use Lightning.')}
      />
    )
  }

  if (status?.state !== 'on') return null

  return (
    <StateCard
      mark={<ZapMark tone='accent' />}
      title={t('Node running')}
      body={
        status.custody === 'service'
          ? t('The service holds your Lightning balance. Its operator can spend it.')
          : undefined
      }
    />
  )
}

function ZapMark({ tone }: { tone: ComponentProps<typeof UiDebossIcon>['tone'] }) {
  return <UiDebossIcon icon={ZapIcon} tone={tone} isFilled />
}

function WaitCard({ status }: { status: NodeWaitStatus }) {
  const { title, hint } = useNodeWait(status)

  return (
    <StateCard
      mark={
        <View className='size-10 items-center justify-center'>
          <Spinner size='sm' />
        </View>
      }
      title={title}
      body={hint}
    />
  )
}

function StateCard({ mark, title, body }: { mark: ReactNode; title: string; body?: string }) {
  return (
    <Card className='gap-3'>
      <View className='flex-row items-center gap-3'>
        {mark}
        <UiText variant='title-large' className='flex-1'>
          {title}
        </UiText>
      </View>
      {body !== undefined && (
        <UiText variant='body-medium' className='text-muted'>
          {body}
        </UiText>
      )}
    </Card>
  )
}

/** Replaces a node the service lost, once asked twice: the consequence, then the passcode. */
function RecreateNode({ scope }: { scope: LightningScope }) {
  const { t } = useTranslation()
  const errorMessage = useLightningErrorMessage()
  const recreate = useMutation(lightningMutations.recreateNode(scope))
  const { confirm, element } = useConfirmLocalAuth()
  const [isAsking, setIsAsking] = useState(false)

  const run = async () => {
    if (!(await confirm(t('Delete and create a new node')))) return

    try {
      await recreate.mutateAsync()
    } catch (error) {
      void emitter.emit('error', {
        message: errorMessage.ofError(error, t("Couldn't create a new node. Try again.")),
      })
      return
    }

    setIsAsking(false)
  }

  return (
    <>
      <UiButtonGhostDanger icon={RefreshCwIcon} onPress={() => setIsAsking(true)}>
        {t('Delete and create a new node')}
      </UiButtonGhostDanger>
      <DangerConfirmSheet
        isOpen={isAsking}
        onOpenChange={setIsAsking}
        title={t('Delete and create a new node?')}
        description={t(
          'The service lost your node. This deletes it and creates a new, empty one. Funds on the lost node are gone.',
        )}
        confirmLabel={t('Delete and create')}
        pendingLabel={t('Creating a new node…')}
        isPending={recreate.isPending}
        onConfirm={() => void run()}
      />
      {element}
    </>
  )
}
