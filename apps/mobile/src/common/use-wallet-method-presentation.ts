import { useTranslation } from 'react-i18next'

import { chainFamilyUi, type DappMethodCopy } from '@/common/chain-families'
import { lightningDappMethods } from '@/common/lightning/dapp-methods'

/**
 * Translates chain families and their wallet methods, from each family's entry in
 * `chainFamilyUi`; the Lightning methods read the same in every family. An unknown family has no
 * name (callers show its chains' names, never the id); an unknown method has no copy (callers show
 * the method id as a machine value).
 */
export function useWalletMethodPresentation(): {
  familyName: (family: string) => string | undefined
  method: (family: string, methodId: string) => DappMethodCopy | undefined
} {
  const { t } = useTranslation()
  const familyOf = (family: string) =>
    Object.hasOwn(chainFamilyUi, family)
      ? chainFamilyUi[family as keyof typeof chainFamilyUi]
      : undefined

  return {
    familyName: family => familyOf(family)?.name,
    method: (family, methodId) => {
      const lightning: Readonly<Record<string, DappMethodCopy>> = lightningDappMethods(t)

      if (Object.hasOwn(lightning, methodId)) return lightning[methodId]

      const methods = familyOf(family)?.dappMethods(t)

      return methods !== undefined && Object.hasOwn(methods, methodId)
        ? methods[methodId]
        : undefined
    },
  }
}
