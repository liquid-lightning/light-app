import type { LightningScope } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, ListGroup } from 'heroui-native'
import { RefreshCwIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { lightningMutations } from '@/api/modules/lightning'
import { DangerConfirmDialog } from '@/app-screens/app/components/DangerConfirmDialog'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { useConfirmLocalAuth } from '@/app-screens/app/screens/Settings/hooks/use-confirm-local-auth'
import { LightningCustodyLabel } from '@/common/Lightning/LightningCustodyLabel'
import { LightningNodeWait } from '@/common/Lightning/LightningNodeWait'
import { LightningStatusChip } from '@/common/Lightning/LightningStatusChip'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import { useLightningNodeStatus } from '@/common/Lightning/use-lightning-node-status'
import { emitter } from '@/core'
import { UiLucideIcon } from '@/ui/icons/UiLucideIcon'

type Props = {
  scope: LightningScope
}

/**
 * The enabled node's status, read actively (this page is where the user looks
 * at the node), and light-app's reconnect while it is offline. A node the
 * service lost (`failed: node-failed`) offers "Delete and create a new node"
 * (plan §5.3).
 */
export function NodeStatus({ scope }: Props) {
  const { t } = useTranslation()
  const node = useLightningNodeStatus(scope)
  const errorMessage = useLightningErrorMessage()
  const recreate = useMutation(lightningMutations.recreateNode(scope))
  const { confirm, element } = useConfirmLocalAuth()
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const recreateNode = async () => {
    setIsDialogOpen(false)

    if (!(await confirm(t('Delete and create a new node')))) return

    try {
      await recreate.mutateAsync()
    } catch (error) {
      void emitter.emit('error', {
        message: errorMessage.ofError(error, t("Couldn't create a new node. Try again.")),
      })
    }
  }

  const { status, failure } = node
  const isNodeFailed = status?.state === 'failed' && status.code === 'node-failed'

  return (
    <>
      <SettingsGroup title={t('Status')}>
        <ListGroup.Item>
          <ListGroup.ItemContent>
            <ListGroup.ItemTitle>{t('Lightning node')}</ListGroup.ItemTitle>
            {status?.state === 'on' && <LightningCustodyLabel custody={status.custody} />}
          </ListGroup.ItemContent>
          {status && (
            <ListGroup.ItemSuffix>
              <LightningStatusChip status={status} />
            </ListGroup.ItemSuffix>
          )}
        </ListGroup.Item>
      </SettingsGroup>

      {/* Offline, or the first read failed: why, and the reconnect. */}
      {failure !== null && (
        <Alert status='danger'>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{t('Offline')}</Alert.Title>
            <Alert.Description>{failure}</Alert.Description>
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
      )}
      {status && <LightningNodeWait status={status} />}

      {isNodeFailed && (
        <SettingsGroup title={t('Danger zone')}>
          <ListGroup.Item
            accessibilityRole='button'
            disabled={recreate.isPending}
            onPress={() => setIsDialogOpen(true)}
          >
            <ListGroup.ItemPrefix>
              <UiLucideIcon as={RefreshCwIcon} size={20} className='text-danger' />
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle className='text-danger'>
                {t('Delete and create a new node')}
              </ListGroup.ItemTitle>
              {recreate.isPending && (
                <ListGroup.ItemDescription>{t('Creating a new node…')}</ListGroup.ItemDescription>
              )}
            </ListGroup.ItemContent>
          </ListGroup.Item>
        </SettingsGroup>
      )}

      <DangerConfirmDialog
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('Delete and create a new node?')}
        description={t(
          'The service lost your node. This deletes it and creates a new, empty one. Funds on the lost node are gone.',
        )}
        confirmLabel={t('Delete and create')}
        pendingLabel={t('Creating a new node…')}
        isPending={recreate.isPending}
        onConfirm={() => void recreateNode()}
      />

      {element}
    </>
  )
}
