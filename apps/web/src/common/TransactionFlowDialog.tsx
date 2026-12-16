import { AlertCircleIcon, CheckmarkCircle02Icon, CircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { TransactionStepStatus } from '@repo/web3'
import { useSnapshot } from '@repo/web3/react'

import { transactionFlow } from '@/core/web3'
import { useTranslate } from '@/localization/utils'
import { UiAlert, UiAlertDescription } from '@/ui/UiAlert/base'
import { UiButton } from '@/ui/UiButton/base'
import {
  UiDialog,
  UiDialogContent,
  UiDialogDescription,
  UiDialogFooter,
  UiDialogHeader,
  UiDialogTitle,
} from '@/ui/UiDialog/base'
import { UiSpinner } from '@/ui/UiSpinner/base'

type StepState = 'done' | 'upcoming' | TransactionStepStatus

function StepIcon({ state }: { state: StepState }) {
  if (state === 'running') return <UiSpinner />
  if (state === 'done') {
    return (
      <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className='text-primary size-4' />
    )
  }
  if (state === 'failed') {
    return (
      <HugeiconsIcon icon={AlertCircleIcon} strokeWidth={2} className='text-destructive size-4' />
    )
  }
  return (
    <HugeiconsIcon icon={CircleIcon} strokeWidth={2} className='text-muted-foreground size-4' />
  )
}

/**
 * Presents the shared transaction flow. Mounted once at the app root; callers
 * await `transactionFlow.submit(steps)` instead of rendering it themselves.
 */
export function TransactionFlowDialog() {
  const snapshot = useSnapshot(transactionFlow)
  const { translate } = useTranslate()

  if (snapshot.status === 'idle') return null

  const { steps, currentStep, stepStatus } = snapshot

  const getStepState = (index: number): StepState => {
    if (index < currentStep) return 'done'
    if (index > currentStep) return 'upcoming'
    return stepStatus
  }

  return (
    <UiDialog
      open
      onOpenChange={open => {
        if (!open) transactionFlow.cancel()
      }}
    >
      <UiDialogContent>
        <UiDialogHeader>
          <UiDialogTitle>{translate('Confirm transactions')}</UiDialogTitle>
          <UiDialogDescription>
            {translate('Approve each step in your wallet.')}
          </UiDialogDescription>
        </UiDialogHeader>

        <ol className='flex flex-col gap-3'>
          {steps.map((step, index) => (
            <li key={index} className='flex gap-3'>
              <span className='mt-0.5'>
                <StepIcon state={getStepState(index)} />
              </span>
              <div className='flex flex-col gap-1'>
                <span className='font-medium'>{step.title}</span>
                {step.description && (
                  <span className='text-muted-foreground'>{step.description}</span>
                )}
              </div>
            </li>
          ))}
        </ol>

        {stepStatus === 'failed' && (
          <UiAlert variant='destructive'>
            <HugeiconsIcon icon={AlertCircleIcon} strokeWidth={2} />
            <UiAlertDescription>
              {translate('This step failed. Try again or cancel.')}
            </UiAlertDescription>
          </UiAlert>
        )}

        <UiDialogFooter>
          <UiButton variant='outline' onClick={transactionFlow.cancel}>
            {translate('Cancel')}
          </UiButton>
          <UiButton disabled={stepStatus === 'running'} onClick={transactionFlow.start}>
            {stepStatus === 'failed' ? translate('Try again') : translate('Continue')}
          </UiButton>
        </UiDialogFooter>
      </UiDialogContent>
    </UiDialog>
  )
}
