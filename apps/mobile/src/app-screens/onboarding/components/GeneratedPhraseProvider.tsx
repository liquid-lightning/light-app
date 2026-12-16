import { keyManagerSecretMaterial } from '@repo/wallet-core'
import { createContext, type PropsWithChildren, useContext, useMemo, useState } from 'react'

type GeneratedPhrase = {
  phrase: string
  words: string[]
  /** Replaces the phrase with a fresh one. */
  regenerate: () => void
}

const GeneratedPhraseContext = createContext<GeneratedPhrase | null>(null)

/** Holds the phrase being created, in memory only, for as long as onboarding is mounted. */
export function GeneratedPhraseProvider({ children }: PropsWithChildren) {
  const [phrase, setPhrase] = useState(() =>
    keyManagerSecretMaterial.generateMnemonic(globalThis.crypto),
  )

  const value = useMemo<GeneratedPhrase>(
    () => ({
      phrase,
      words: keyManagerSecretMaterial.splitMnemonicWords(phrase),
      regenerate: () => setPhrase(keyManagerSecretMaterial.generateMnemonic(globalThis.crypto)),
    }),
    [phrase],
  )

  return <GeneratedPhraseContext value={value}>{children}</GeneratedPhraseContext>
}

export function useGeneratedPhrase() {
  const context = useContext(GeneratedPhraseContext)

  if (!context) throw new Error('useGeneratedPhrase must be used within GeneratedPhraseProvider')

  return context
}
