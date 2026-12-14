import { createContext, useContext } from 'react'

/** The confirmation a request body renders: its id, and whether its approval is completing. */
export type ConfirmationEntry = { id: string; isBusy: boolean }

export const ConfirmationEntryContext = createContext<ConfirmationEntry | null>(null)

export function useConfirmationEntry(): ConfirmationEntry {
  const entry = useContext(ConfirmationEntryContext)

  if (!entry) throw new Error('ConfirmationPage must be rendered by the DappRequest page')

  return entry
}
