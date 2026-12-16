import { type AddChainInput, type ChainRecord, isChainSettingsError } from '@repo/wallet-core'
import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { walletMutations } from '@/api/modules/wallet'
import { emitter } from '@/core'

/** The root error's type when adding found the network already stored. */
export const CHAIN_EXISTS_ERROR = 'chain-exists'

type Options<T extends FieldValues> = {
  /** The family's name, as its registry entry gives it. */
  familyName: string
  /** The network to edit; without one, the form adds a new network. */
  chain: ChainRecord | undefined
  /** Whether the network edited is a custom one, which can be removed. */
  isRemovable: boolean
  isSubmitting: boolean
  setError: UseFormSetError<T>
  /** The field of the backend URL, where the backend's refusals show. */
  backendField: FieldPath<T>
}

/** What the shared parts of a network form read from `useNetworkFormActions`. */
export type NetworkFormActions = {
  familyName: string
  isEditing: boolean
  isRemovable: boolean
  isSaving: boolean
  isRemoving: boolean
  isBusy: boolean
  submitLabel: string
  removeLabel: string
  /** The stored network adding found; read with a root error of type `CHAIN_EXISTS_ERROR`. */
  existingChainId: string | undefined
  /** Adds the network, or saves the one edited. */
  save: (draft: AddChainInput['chain']) => Promise<void>
  remove: () => Promise<void>
}

/**
 * What every family's network form does around its own fields: stores the network, shows the
 * core's `ChainSettingsError` where it belongs, removes a custom network, and the labels and busy
 * state of its buttons.
 */
export function useNetworkFormActions<T extends FieldValues>({
  familyName,
  chain,
  isRemovable,
  isSubmitting,
  setError,
  backendField,
}: Options<T>): NetworkFormActions {
  const { t } = useTranslation()
  const addChain = useMutation(walletMutations.addChain())
  const updateChain = useMutation(walletMutations.updateChain())
  const removeChain = useMutation(walletMutations.removeChain())
  // The network the wallet already has when adding found the backend serves one of its own.
  const [existingChainId, setExistingChainId] = useState<string | undefined>()

  const isEditing = chain !== undefined
  const isSaving = isSubmitting || addChain.isPending || updateChain.isPending
  const isRemoving = removeChain.isPending
  const isBusy = isSaving || isRemoving

  let submitLabel = isSaving ? t('Adding…') : t('Add network')
  if (isEditing) submitLabel = isSaving ? t('Saving…') : t('Save')
  const removeLabel = isRemoving ? t('Removing…') : t('Remove network')

  /**
   * Adds the network, or saves the one edited. The core reads which network the backend serves
   * before it stores anything; what it finds is a `ChainSettingsError` shown where it belongs.
   * Other refusals cannot follow from the form, so the user gets a general message and the
   * mutation cache records them.
   */
  const save = async (draft: AddChainInput['chain']) => {
    try {
      if (chain) {
        await updateChain.mutateAsync({ chain: { ...draft, id: chain.id } })
        void emitter.emit('success', { message: t('{{name}} saved', { name: chain.name }) })
      } else {
        await addChain.mutateAsync({ chain: draft })
      }
    } catch (error) {
      if (isChainSettingsError(error, 'chain-exists')) {
        setExistingChainId(error.chainId)
        setError('root', {
          type: CHAIN_EXISTS_ERROR,
          message: t('This network already exists. Edit it instead.'),
        })

        return
      }
      if (isChainSettingsError(error, 'chain-mismatch')) {
        setError(backendField, { message: t('This backend serves a different network.') })

        return
      }
      if (isChainSettingsError(error, 'network-mismatch')) {
        setError(backendField, {
          message: t('This backend serves a different kind of network than the one picked.'),
        })

        return
      }
      if (isChainSettingsError(error, 'backend-unreachable')) {
        setError(backendField, { message: t("Couldn't reach this backend.") })

        return
      }
      if (isChainSettingsError(error, 'wrong-family')) {
        setError(backendField, {
          message: t('This backend serves a network that is not {{name}}.', { name: familyName }),
        })

        return
      }

      void emitter.emit('error', {
        message: isEditing
          ? t("Couldn't save the network. Try again.")
          : t("Couldn't add the network. Try again."),
      })

      return
    }

    router.dismissTo('/settings/networks')
  }

  // A custom network is removed without asking.
  const remove = async () => {
    // Only a custom network being edited offers removal.
    if (!chain || !isRemovable) return

    try {
      await removeChain.mutateAsync({ chainId: chain.id })
    } catch {
      void emitter.emit('error', { message: t("Couldn't remove the network. Try again.") })

      return
    }

    router.dismissTo('/settings/networks')
  }

  return {
    familyName,
    isEditing,
    isRemovable,
    isSaving,
    isRemoving,
    isBusy,
    submitLabel,
    removeLabel,
    existingChainId,
    save,
    remove,
  }
}
