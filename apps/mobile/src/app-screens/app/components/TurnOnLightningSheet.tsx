import { type ChainId, isTestChain } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { ControlField, Label, LinkButton } from 'heroui-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { lightningMutations } from '@/api/modules/lightning'
import type { ScopedChain } from '@/api/modules/wallet'
import { CustodySheet } from '@/app-screens/app/components/CustodySheet'
import { MutationErrorAlert } from '@/app-screens/app/components/MutationErrorAlert'
import { useConfirmLocalAuth } from '@/app-screens/app/hooks/use-confirm-local-auth'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { NetworkChip } from '@/common/NetworkChip'
import { emitter } from '@/core'
import UiBottomSheetControlled from '@/ui/UiBottomSheet/controlled'
import UiButtonPending from '@/ui/UiButton/pending'
import { UiText } from '@/ui/UiText'
import { UiWarningLine } from '@/ui/UiWarningLine'

type Props = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The account on each network Lightning can be turned on for: at least one. */
  networks: readonly ScopedChain[]
}

/**
 * Turns Lightning on (plan §7.1) after the custody terms and the user's confirmation, on one
 * network or several. The core recovers the account's existing node first and registers one only
 * when none exists, so a restored wallet gets "Lightning restored". Mounted by the page rather
 * than by the "Turn on" that opens it: that one goes away once Lightning is on.
 */
export function TurnOnLightningSheet({ isOpen, onOpenChange, networks }: Props) {
  const { t } = useTranslation()
  const { confirm, element } = useConfirmLocalAuth()
  const [isBusy, setIsBusy] = useState(false)

  return (
    <>
      <UiBottomSheetControlled
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        title={t('Turn on Lightning')}
        isBusy={isBusy}
      >
        <TurnOnLightningForm
          networks={networks}
          confirm={confirm}
          onBusyChange={setIsBusy}
          onDone={() => onOpenChange(false)}
        />
      </UiBottomSheetControlled>
      {element}
    </>
  )
}

type FormProps = Pick<Props, 'networks'> & {
  confirm: (reason: string) => Promise<boolean>
  onBusyChange: (isBusy: boolean) => void
  onDone: () => void
}

function TurnOnLightningForm({ networks, confirm, onBusyChange, onDone }: FormProps) {
  const { t } = useTranslation()
  const errorMessage = useLightningErrorMessage()
  const enable = useMutation(lightningMutations.enable())
  // Those on offer as the sheet opened: one turned on here leaves only once the others are done.
  const [offered, setOffered] = useState(networks)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<ChainId>>(() => {
    const first = networks.find(({ chain }) => !isTestChain(chain.id)) ?? networks[0]

    return new Set(first && [first.chain.id])
  })
  const [isRunning, setIsRunning] = useState(false)
  const [failures, setFailures] = useState<{ network: ScopedChain; message: string }[]>([])
  const [isCustodyOpen, setIsCustodyOpen] = useState(false)

  const toggle = (chainId: ChainId, isSelected: boolean) => {
    const next = new Set(selectedIds)

    if (isSelected) next.add(chainId)
    else next.delete(chainId)

    setSelectedIds(next)
  }

  const turnOn = async () => {
    if (!(await confirm(t('Turn on Lightning')))) return

    const chosen = offered.filter(({ chain }) => selectedIds.has(chain.id))
    const failed: typeof failures = []
    let isRestored = false

    setFailures([])
    setIsRunning(true)
    onBusyChange(true)

    // One at a time: each registers or recovers a node of its own.
    for (const network of chosen) {
      try {
        const { restored } = await enable.mutateAsync(network.scope)
        isRestored ||= restored
      } catch (error) {
        failed.push({
          network,
          message: errorMessage.ofError(error, t("Couldn't turn on Lightning. Try again.")),
        })
      }
    }

    setIsRunning(false)
    onBusyChange(false)

    if (failed.length < chosen.length) {
      void emitter.emit('success', {
        message: isRestored ? t('Lightning restored') : t('Lightning is on'),
      })
    }

    if (failed.length === 0) {
      onDone()
      return
    }

    // Those turned on already say so on the page; the others stay here to try again.
    setOffered(failed.map(({ network }) => network))
    setSelectedIds(new Set(failed.map(({ network }) => network.chain.id)))
    setFailures(failed)
  }

  const [onlyNetwork] = offered

  return (
    <>
      {(() => {
        if (offered.length > 1) {
          return (
            <View>
              {offered.map(({ chain }) => (
                <ControlField
                  key={chain.id}
                  className='py-2.5'
                  isSelected={selectedIds.has(chain.id)}
                  isDisabled={isRunning}
                  onSelectedChange={isSelected => toggle(chain.id, isSelected)}
                >
                  <ControlField.Indicator variant='checkbox' />
                  <Label className='flex-1'>{chain.name}</Label>
                </ControlField>
              ))}
            </View>
          )
        }

        return (
          onlyNetwork && (
            <View className='flex-row'>
              <NetworkChip id={onlyNetwork.chain.id} name={onlyNetwork.chain.name} />
            </View>
          )
        )
      })()}
      <UiWarningLine>
        {t('The service holds your Lightning balance. Its operator can spend it.')}
      </UiWarningLine>
      <UiText variant='body-medium' className='text-muted'>
        {t(
          "If the service loses your node, channel funds may not come back. Lightning can't be turned off later.",
        )}
      </UiText>
      <LinkButton className='self-start' onPress={() => setIsCustodyOpen(true)}>
        {t('Custody')}
      </LinkButton>
      {failures.map(({ network, message }) => (
        <MutationErrorAlert
          key={network.chain.id}
          subject={failures.length > 1 ? network.chain.name : undefined}
          message={message}
        />
      ))}
      <UiButtonPending
        size='lg'
        isPending={isRunning}
        isDisabled={selectedIds.size === 0}
        onPress={() => void turnOn()}
      >
        {t('Turn on Lightning')}
      </UiButtonPending>
      <CustodySheet isOpen={isCustodyOpen} onOpenChange={setIsCustodyOpen} />
    </>
  )
}
