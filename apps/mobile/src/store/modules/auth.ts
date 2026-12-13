import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { create } from 'zustand'
import { combine, createJSONStorage, persist } from 'zustand/middleware'

import type { SigningKeyProtection } from '@/core/auth'
import {
  createSigningKey,
  destroySigningKey,
  isBiometricProtectionAvailable,
  signWithStoredKey,
} from '@/core/auth'
import { logger } from '@/core/logging'

import { zustandStorage } from '../helpers'

const log = logger.child({ module: 'auth-store' })

// ─── Store: public key material only ─────────────────────────────────────────

// The secret scalar lives in the OS keystore and is read only inside a signing
// call. What is kept here is public by definition, so ordinary MMKV storage is
// the right backend — and being persisted is what lets a cold start resolve
// authorization without an OS prompt.
const useAuthStore = create(
  persist(
    combine(
      {
        publicKey: null as string | null,
        protection: 'device-unlock' as SigningKeyProtection,
      },
      setState => ({
        setSigningKey: (publicKey: string, protection: SigningKeyProtection) =>
          setState({ publicKey, protection }),
        clearSigningKey: () => setState({ publicKey: null, protection: 'device-unlock' }),
      }),
    ),
    {
      name: 'auth-store',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),

      partialize: state => ({
        publicKey: state.publicKey,
        protection: state.protection,
      }),

      // Persisted input is `unknown` — a malformed entry degrades to signed out
      // rather than being cast into state.
      merge: (persisted, current) => {
        const candidate = persisted as Partial<{ publicKey: unknown; protection: unknown }>

        const protection: SigningKeyProtection =
          candidate?.protection === 'biometric' ? 'biometric' : 'device-unlock'

        return {
          ...current,
          publicKey: typeof candidate?.publicKey === 'string' ? candidate.publicKey : null,
          protection,
        }
      },
    },
  ),
)

// ─── Derived state ────────────────────────────────────────────────────────────

const useIsAuthorized = () => useAuthStore(state => state.publicKey !== null)

const usePublicKey = () => useAuthStore(state => state.publicKey)

// ─── Logic hooks ──────────────────────────────────────────────────────────────

const useSignIn = () => {
  const setSigningKey = useAuthStore(state => state.setSigningKey)

  return useCallback(async () => {
    const protection: SigningKeyProtection = isBiometricProtectionAvailable()
      ? 'biometric'
      : 'device-unlock'

    const { publicKey } = await createSigningKey(protection)

    setSigningKey(publicKey, protection)

    return publicKey
  }, [setSigningKey])
}

const useSignOut = () => {
  const protection = useAuthStore(state => state.protection)
  const clearSigningKey = useAuthStore(state => state.clearSigningKey)

  return useCallback(async () => {
    // Clearing the public key is what actually signs the user out, so it must
    // happen even when the keystore delete fails — staying authorized is the
    // worse outcome, and this runs from the lockout-escape path. A stranded
    // secret is harmless: the next createSigningKey overwrites the same slot.
    try {
      await destroySigningKey(protection)
    } catch (error) {
      log.error('Could not delete the stored signing key', error)
    } finally {
      clearSigningKey()
    }
  }, [clearSigningKey, protection])
}

const useSignMessage = () => {
  const { t } = useTranslation()
  const protection = useAuthStore(state => state.protection)

  return useCallback(
    (message: Uint8Array) =>
      signWithStoredKey({
        message,
        protection,
        authenticationPrompt: t('Confirm it’s you to sign'),
      }),
    [protection, t],
  )
}

// ─── Public API ───────────────────────────────────────────────────────────────

export const authStore = {
  useAuthStore,

  useIsAuthorized,
  usePublicKey,

  useSignIn,
  useSignOut,
  useSignMessage,
}
