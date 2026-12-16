import type { ActiveConfirmation } from '@repo/wallet-core'
import { createContext, useContext } from 'react'

/** The confirmation a request body renders: its id, and whether its approval is completing. */
export function confirmationEntryOf({ id, stage }: Pick<ActiveConfirmation, 'id' | 'stage'>) {
  return { id, isBusy: stage === 'completing' }
}

type ConfirmationEntry = ReturnType<typeof confirmationEntryOf>

export const ConfirmationEntryContext = createContext<ConfirmationEntry | null>(null)

export function useConfirmationEntry(): ConfirmationEntry {
  const entry = useContext(ConfirmationEntryContext)

  if (!entry) throw new Error('ConfirmationPage must be rendered by the DappRequest page')

  return entry
}
