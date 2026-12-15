import type { EmberEndpoint, NodeAttachment } from '@repo/liquid-native'

import type { LightningRegistrar, NodeDerivation } from '../../../../lightning/contract'
import { SERVICE_NODE_DERIVATION } from '../liquidLightningKeys'
import { emberCall, emberErrorOf } from './emberErrors'
import { EMBER_PROVIDER, type EmberNative, emberCredentials, readEmberEndpoint } from './emberTypes'

export type EmberRegistrarDependencies = {
  native: EmberNative
  /** The node mnemonic of an account mnemonic (BIP-85, plan §5.1). */
  deriveNodeMnemonic: (accountMnemonic: string, derivation: NodeDerivation) => string
}

/**
 * `Register` lets the deployment pick its network (plan T8): a wrong one would crash-loop the
 * node, so the core checks the node's reported network instead.
 */
const DEPLOYMENT_NETWORK = ''

/**
 * `Register` and `Recover` present the endpoint's app certificate: one the native layer cannot
 * read is the deployment's configuration, not this device's credentials.
 */
const REGISTRATION_CODES = { InvalidCertificate: 'provider' } as const

/**
 * Registration with ember (plan §5, §7.1): `Recover` first, `Register` only when ember has no node
 * for the key, since a second `Register` orphans the first node's resources. The auth key comes
 * from the node mnemonic's full 64-byte seed (native `ember_recover` / `ember_register`).
 */
export function createEmberRegistrar({
  deriveNodeMnemonic,
  native,
}: EmberRegistrarDependencies): LightningRegistrar {
  const derivation = SERVICE_NODE_DERIVATION

  /** An expired challenge (`InvalidArgument`) is retried once (plan §7.1). */
  async function retryingChallenge(run: () => Promise<NodeAttachment>): Promise<NodeAttachment> {
    try {
      return await run()
    } catch (error) {
      if (emberErrorOf(native, error)?.tag !== 'InvalidArgument') throw error

      return run()
    }
  }

  const recover = (endpoint: EmberEndpoint, nodeMnemonic: string) =>
    retryingChallenge(() => native.emberRecover(endpoint, nodeMnemonic))

  const register = (endpoint: EmberEndpoint, nodeMnemonic: string) =>
    retryingChallenge(() => native.emberRegister(endpoint, nodeMnemonic, DEPLOYMENT_NETWORK))

  const attached = ({ device, nodeId }: NodeAttachment) => ({
    credentials: emberCredentials(device),
    providerNodeId: nodeId,
  })

  return {
    async attach({ account, endpoint }) {
      const ember = readEmberEndpoint(endpoint)

      return account(accountMnemonic =>
        emberCall(
          native,
          async () => {
            const nodeMnemonic = deriveNodeMnemonic(accountMnemonic, derivation)

            try {
              return { ...attached(await recover(ember, nodeMnemonic)), created: false }
            } catch (error) {
              if (emberErrorOf(native, error)?.tag !== 'NotFound') throw error
            }

            return { ...attached(await register(ember, nodeMnemonic)), created: true }
          },
          REGISTRATION_CODES,
        ),
      )
    },

    custody: 'service',
    derivation,
    provider: EMBER_PROVIDER,

    async recreate({ account, endpoint }) {
      const ember = readEmberEndpoint(endpoint)

      // Plan §5.3: Recover → DeleteNode → Register, same key. A node already gone (a re-create
      // that failed after its delete) is only registered.
      return account(accountMnemonic =>
        emberCall(
          native,
          async () => {
            const nodeMnemonic = deriveNodeMnemonic(accountMnemonic, derivation)
            let lost: NodeAttachment | null = null

            try {
              lost = await recover(ember, nodeMnemonic)
            } catch (error) {
              if (emberErrorOf(native, error)?.tag !== 'NotFound') throw error
            }

            if (lost) {
              const node = await native.emberConnect(ember.url, lost.device)

              try {
                await node.deleteNode()
              } finally {
                node.uniffiDestroy()
              }
            }

            return attached(await register(ember, nodeMnemonic))
          },
          REGISTRATION_CODES,
        ),
      )
    },

    async renew({ account, endpoint }) {
      const ember = readEmberEndpoint(endpoint)

      return account(accountMnemonic =>
        emberCall(
          native,
          async () =>
            attached(await recover(ember, deriveNodeMnemonic(accountMnemonic, derivation))),
          REGISTRATION_CODES,
        ),
      )
    },
  }
}
