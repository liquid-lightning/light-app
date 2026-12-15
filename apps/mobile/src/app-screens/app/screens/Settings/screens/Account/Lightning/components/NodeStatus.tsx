import type { LightningScope } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { Button } from 'heroui-native'
import { RefreshCwIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations } from '@/api/modules/lightning'
import { SettingsMenuItem } from '@/app-screens/app/components/SettingsMenuItem'
import { DangerConfirmDialog } from '@/app-screens/app/screens/Settings/components/DangerConfirmDialog'
import { SettingsGroup } from '@/app-screens/app/screens/Settings/components/SettingsGroup'
import { useConfirmLocalAuth } from '@/app-screens/app/screens/Settings/hooks/use-confirm-local-auth'
import { LightningCustodyLabel } from '@/common/Lightning/LightningCustodyLabel'
import { LightningNodeWait } from '@/common/Lightning/LightningNodeWait'
import { LightningStatusChip } from '@/common/Lightning/LightningStatusChip'
import { useLightningErrorMessage } from '@/common/Lightning/use-lightning-error-message'
import { useLightningNodeStatus } from '@/common/Lightning/use-lightning-node-status'
import { emitter } from '@/core'
import { UiText } from '@/ui/UiText'

type Props = {
  scope: LightningScope
}

/**
 * The enabled node's status, read actively (this page is where the user looks
 * at the node), and light-app's offline tap to reconnect. A node the service
 * lost (`failed: node-failed`) offers "Delete and create a new node" (plan §5.3).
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
        <View className='bg-surface gap-3 rounded-2xl p-4'>
          <View className='flex-row items-center justify-between gap-3'>
            <UiText variant='title-small'>{t('Lightning node')}</UiText>
            {status && <LightningStatusChip status={status} onReconnect={node.reconnect} />}
          </View>
          {status && <LightningNodeWait status={status} />}
          {failure !== null && (
            <UiText variant='body-small' className='text-danger'>
              {failure}
            </UiText>
          )}
          {/* The first read failed: no status chip to tap, so the reconnect shows here. */}
          {!status && (
            <Button
              variant='secondary'
              size='sm'
              isDisabled={node.isReconnecting}
              onPress={node.reconnect}
            >
              {t('Reconnect')}
            </Button>
          )}
          {status?.state === 'on' && <LightningCustodyLabel custody={status.custody} />}
        </View>
      </SettingsGroup>

      {isNodeFailed && (
        <SettingsGroup title={t('Danger zone')}>
          <SettingsMenuItem
            icon={RefreshCwIcon}
            iconTone='danger'
            variant='danger'
            title={t('Delete and create a new node')}
            subtitle={recreate.isPending ? t('Creating a new node…') : undefined}
            showChevron={false}
            disabled={recreate.isPending}
            onPress={() => setIsDialogOpen(true)}
          />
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
