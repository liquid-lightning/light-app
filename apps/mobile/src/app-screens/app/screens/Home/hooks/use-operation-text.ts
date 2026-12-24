import type { LightningOperation, LightningOperationStepKind } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'

/** The step an operation is at: the first one not done, or its last once all are. */
function currentStepOf({ steps }: LightningOperation) {
  const index = steps.findIndex(({ status }) => status !== 'done')

  return { index: index === -1 ? steps.length - 1 : index, step: steps.at(index) }
}

/** What an operation's steps are called, and why one stopped, in the user's terms. */
export function useOperationText() {
  const { t } = useTranslation()
  const errorMessage = useLightningErrorMessage()

  const destinations = {
    'top-up': t('to your node'),
    'fee-balance': t('to the fee balance'),
    open: t('opening the channel'),
    close: t('closing the channel'),
    withdraw: t('to your wallet'),
  } satisfies Record<LightningOperationStepKind, string>

  const failures = {
    'top-up': t("Couldn't send to your node"),
    'fee-balance': t("Couldn't top up the fee balance"),
    open: t("Couldn't open the channel"),
    close: t("Couldn't close the channel"),
    withdraw: t("Couldn't move to your wallet"),
  } satisfies Record<LightningOperationStepKind, string>

  return {
    /** How far a running operation of `amount` is: "0.0010 · step 1 of 2, to your node". */
    progress: (operation: LightningOperation, amount: string) => {
      const { index, step } = currentStepOf(operation)
      const destination = step && destinations[step.kind]

      if (operation.steps.length === 1) {
        return t('{{amount}} · {{destination}}', { amount, destination })
      }

      return t('{{amount}} · step {{step}} of {{total}}, {{destination}}', {
        amount,
        destination,
        step: index + 1,
        total: operation.steps.length,
      })
    },
    /** What failed: "Couldn't open the channel". */
    failure: (kind: LightningOperationStepKind) => failures[kind],
    /** Why it failed. */
    failureReason: ({ stopCode, steps }: LightningOperation) => {
      const failed = steps.find(({ status }) => status === 'failed')
      const fallback =
        failed?.kind === 'top-up'
          ? t('The transfer from your wallet failed.')
          : t('The Lightning service rejected the request.')

      // The answer never came and the transaction was never found.
      if (stopCode === 'transport') return t("We couldn't find this transaction on the network.")

      return stopCode === null ? fallback : errorMessage.ofCode(stopCode, fallback)
    },
  }
}
