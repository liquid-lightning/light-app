import type { DappChainFamily } from './contract'

/** The chain families the wallet serves dapps on, and which one owns a chain. */
export type DappFamilies = {
  byId: (familyId: string) => DappChainFamily | undefined
  /** The first family, in order, that owns `chainId`, with the chain's name. */
  resolveChain: (chainId: string) => Promise<{ family: DappChainFamily; name: string } | null>
}

export function createDappFamilies(families: readonly DappChainFamily[]): DappFamilies {
  const byId = new Map(families.map(family => [family.id, family]))

  const inNamespaceOf = (chainId: string): DappChainFamily[] => {
    const separator = chainId.indexOf(':')

    if (separator <= 0 || separator === chainId.length - 1) return []

    const namespace = chainId.slice(0, separator)

    return families.filter(family => family.namespaces.includes(namespace))
  }

  return {
    byId: familyId => byId.get(familyId),
    async resolveChain(chainId) {
      for (const family of inNamespaceOf(chainId)) {
        const chain = await family.resolveChain(chainId)

        if (chain) return { family, name: chain.name }
      }

      return null
    },
  }
}
