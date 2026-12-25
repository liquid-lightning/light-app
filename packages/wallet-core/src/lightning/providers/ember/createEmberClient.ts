import type { EmberEndpoint, NodeAttachment } from '@repo/wallet-native'

import type { AccountGroupId } from '../../../accounts/account-registry/model/identifiers'
import type { ChainId } from '../../../chains/ChainRecord'
import type { Clock } from '../../../ports'
import type { SecureVaultStorage } from '../../../vault/types'
import {
  type AccountSecretAccess,
  type LightningNode,
  type LightningProviderClient,
  type LightningScope,
  type NodeDerivation,
  serviceNodeDerivation,
} from '../../contract'
import { isLightningError, LightningError } from '../../errors'
import { connectEmberNode, readEmberNodePhase } from './createEmberNode'
import { createEmberDevices } from './emberDevices'
import { emberCall, emberErrorOf } from './emberErrors'
import {
  EMBER_PROVIDER,
  type EmberConnection,
  type EmberDeployment,
  type EmberEndpointData,
  type EmberNative,
  readEmberDeployment,
} from './emberTypes'
import { readWrappedAssetInvoice } from './wrappedAssetInvoice'

export type EmberClientDependencies = {
  native: EmberNative
  /** The app's ember deployment per chain id; a chain without one has no ember. */
  endpoints: Readonly<Record<ChainId, EmberEndpointData>>
  /** The vault the client keeps each node's device identity in. */
  storage: () => SecureVaultStorage
  /** The account's secret, which its nodes' keys derive from. */
  accountSecret: (accountGroupId: AccountGroupId) => AccountSecretAccess
  /** The node mnemonic `derivation` gives from a wallet's phrase (BIP-85, plan §5.1). */
  deriveNodeMnemonic: (walletMnemonic: string, derivation: NodeDerivation) => string
  clock: Clock
}

/**
 * `Register` lets the deployment pick its network (plan T8): a wrong one would crash-loop the
 * node, so the core checks the node's reported network instead.
 */
const DEPLOYMENT_NETWORK = ''

/**
 * `Register` and `Recover` present the endpoint's app certificate: one the native layer cannot
 * read is the deployment's configuration, not this device's identity.
 */
const REGISTRATION_CODES = { InvalidCertificate: 'provider' } as const

/** A device identity this close to expiry is renewed before use. */
const RENEW_BEFORE_MS = 30 * 24 * 60 * 60 * 1000

/**
 * The ember client (plan §5, §6.2, §7.1): registration, the mTLS device identity of each node,
 * kept in the vault per scope and renewed by `Recover` when it expires soon, when the deployment
 * changed, or when ember rejects it. `Recover` first, `Register` only when ember has no node for
 * the key, since a second `Register` orphans the first node's resources. The auth key comes from
 * the node mnemonic's full 64-byte seed (native `ember_recover` / `ember_register`).
 */
export function createEmberClient({
  accountSecret,
  clock,
  deriveNodeMnemonic,
  endpoints,
  native,
  storage,
}: EmberClientDependencies): LightningProviderClient {
  const devices = createEmberDevices(storage)
  const deployments = new Map<ChainId, EmberDeployment>()

  const deploymentOf = (chainId: ChainId): EmberDeployment => {
    const known = deployments.get(chainId)

    if (known) return known

    const data = endpoints[chainId]

    if (!data) throw new LightningError('not-available', `No ember deployment for ${chainId}`)

    const deployment = readEmberDeployment(data)

    deployments.set(chainId, deployment)

    return deployment
  }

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

  /**
   * Runs `run` with the scope's node mnemonic and its derivation; ember failures reject with
   * registration codes.
   */
  const withNodeMnemonic = <T>(
    scope: LightningScope,
    run: (nodeMnemonic: string, derivation: NodeDerivation) => Promise<T>,
  ): Promise<T> =>
    accountSecret(scope.accountGroupId)(({ accountIndex, walletMnemonic }) => {
      const derivation = serviceNodeDerivation(accountIndex)

      return emberCall(
        native,
        () => run(deriveNodeMnemonic(walletMnemonic, derivation), derivation),
        REGISTRATION_CODES,
      )
    })

  /** Stores the attachment's device for the scope, then gives its node id. */
  const keep = async (
    scope: LightningScope,
    deployment: EmberDeployment,
    { device, nodeId }: NodeAttachment,
  ): Promise<string> => {
    await devices.put(scope, { device, endpointId: deployment.id })

    return nodeId
  }

  /** A new device identity for the scope's existing node: `Recover` only, never `Register`. */
  const renew = async (scope: LightningScope): Promise<EmberConnection> => {
    const deployment = deploymentOf(scope.chainId)
    const { device } = await withNodeMnemonic(scope, nodeMnemonic =>
      recover(deployment.endpoint, nodeMnemonic),
    )

    await devices.put(scope, { device, endpointId: deployment.id })

    return { device, url: deployment.endpoint.url }
  }

  /** The stored device, renewed first when its deployment changed or it expires soon. */
  const usableConnection = async (scope: LightningScope): Promise<EmberConnection> => {
    const stored = await devices.get(scope)

    if (!stored) throw new LightningError('not-enabled', 'Lightning is not on for this account.')

    const deployment = deploymentOf(scope.chainId)
    const expiresSoon = Number(stored.device.notAfterUnix) * 1000 - clock.now() < RENEW_BEFORE_MS

    return stored.endpointId !== deployment.id || expiresSoon
      ? renew(scope)
      : { device: stored.device, url: deployment.endpoint.url }
  }

  return {
    async attach(scope) {
      const deployment = deploymentOf(scope.chainId)
      const { attachment, created, derivation } = await withNodeMnemonic(
        scope,
        async (nodeMnemonic, derivation) => {
          try {
            return {
              attachment: await recover(deployment.endpoint, nodeMnemonic),
              created: false,
              derivation,
            }
          } catch (error) {
            if (emberErrorOf(native, error)?.tag !== 'NotFound') throw error
          }

          return {
            attachment: await register(deployment.endpoint, nodeMnemonic),
            created: true,
            derivation,
          }
        },
      )

      return { created, derivation, providerNodeId: await keep(scope, deployment, attachment) }
    },

    async connect(scope, nativeAsset) {
      const first = await connectEmberNode(native, await usableConnection(scope), nativeAsset)

      return renewingNode(first, async () =>
        connectEmberNode(native, await renew(scope), nativeAsset),
      )
    },

    custody: 'service',

    forgetAccount: accountGroupId => devices.removeAccount(accountGroupId),

    provider: EMBER_PROVIDER,

    readAssetInvoice: (text, nativeAsset) => readWrappedAssetInvoice(text, nativeAsset.id),

    async recreate(scope) {
      const deployment = deploymentOf(scope.chainId)
      // Plan §5.3: Recover → DeleteNode → Register, same key. A node already gone (a re-create
      // that failed after its delete) is only registered.
      const attachment = await withNodeMnemonic(scope, async nodeMnemonic => {
        let lost: NodeAttachment | null = null

        try {
          lost = await recover(deployment.endpoint, nodeMnemonic)
        } catch (error) {
          if (emberErrorOf(native, error)?.tag !== 'NotFound') throw error
        }

        if (lost) {
          const node = await native.emberConnect(deployment.endpoint.url, lost.device)

          try {
            await node.deleteNode()
          } finally {
            node.uniffiDestroy()
          }
        }

        return register(deployment.endpoint, nodeMnemonic)
      })

      return { providerNodeId: await keep(scope, deployment, attachment) }
    },

    serves: chainId => Object.hasOwn(endpoints, chainId),

    async summary(scope) {
      const connection = await usableConnection(scope)

      try {
        return await readEmberNodePhase(native, connection)
      } catch (error) {
        if (!isLightningError(error, 'credentials')) throw error

        return readEmberNodePhase(native, await renew(scope))
      }
    },
  }
}

/** The node's calls to the provider. Every other method answers at once, from what it was given. */
type NodeMethod = {
  [Key in keyof LightningNode]: LightningNode[Key] extends (...args: never[]) => Promise<unknown>
    ? Key
    : never
}[keyof LightningNode]

/**
 * `first`, whose rejected credentials are renewed once per call: `reconnect` renews the device
 * and opens the node anew, the call runs again on it, and a second rejection stands. Calls
 * rejected together share one renewal.
 */
function renewingNode(
  first: LightningNode,
  reconnect: () => Promise<LightningNode>,
): LightningNode {
  let current = first
  let renewal: Promise<LightningNode> | null = null
  let closed = false

  const renewed = (rejected: LightningNode): Promise<LightningNode> => {
    if (current !== rejected) return Promise.resolve(current)

    renewal ??= reconnect()
      .then(next => {
        rejected.close()
        current = next

        if (closed) next.close()

        return next
      })
      .finally(() => {
        renewal = null
      })

    return renewal
  }

  const invoke = (node: LightningNode, method: NodeMethod, args: unknown[]): Promise<unknown> =>
    Reflect.apply(node[method], node, args)

  const call = async (method: NodeMethod, args: unknown[]): Promise<unknown> => {
    const used = current

    try {
      return await invoke(used, method, args)
    } catch (error) {
      if (!isLightningError(error, 'credentials')) throw error

      return invoke(await renewed(used), method, args)
    }
  }

  // Every method of the node, those that make no call replaced below: the type asks for each.
  const calls = Object.fromEntries(
    (Object.keys(first) as NodeMethod[]).map(method => [
      method,
      (...args: unknown[]) => call(method, args),
    ]),
  ) as Pick<LightningNode, NodeMethod>

  return {
    ...calls,
    close() {
      closed = true
      current.close()
    },
    estimateChannel: input => current.estimateChannel(input),
  }
}
