import {
  ConstantsUtil,
  type CaipAddress,
  type CaipNetwork,
  type ChainNamespace,
  type Hex,
} from '@reown/appkit-common'
import {
  AdapterBlueprint,
  ChainController,
  CoreHelperUtil,
  ProviderController,
  WalletConnectConnector,
  type ChainAdapterConnector,
} from '@reown/appkit-controllers'

import type { Caip25Scopes } from './caip25'
import { readMethodPolicy } from './policy'
import { createInjectedProvider, waitForProvider } from './provider'
import {
  addChain as addChainRpc,
  type AddChainParams,
  createSession,
  getSession,
  injectedInvoke,
  revokeSession,
  switchChain as switchChainRpc,
} from './rpc'
import type {
  CaipInvoke,
  InjectedCaipAdapterOptions,
  InjectedProvider,
  InjectedWallet,
  RawInjectedProvider,
} from './types'
import { type UniversalProvider, walletConnectInvoke } from './walletconnect'

const DEFAULT_ACCOUNT_TYPE = 'payment'

const WALLET_BRIDGE_EVENTS = [
  'accountsChanged',
  'chainChanged',
  'wallet_sessionChanged',
  'disconnect',
] as const

type WalletEntry = {
  wallet: InjectedWallet
  provider: InjectedProvider
  invoke: CaipInvoke
}

export class InjectedCaipAdapter extends AdapterBlueprint<ChainAdapterConnector> {
  private readonly options: InjectedCaipAdapterOptions
  private readonly entries: ReadonlyMap<string, WalletEntry>
  /** The wallet whose session AppKit shows; AppKit connects one account per namespace. */
  private active: WalletEntry | undefined
  private universalProvider: UniversalProvider | undefined

  private walletEventUnsubscribers: Array<() => void> = []
  private lastEmittedAccountId: string | undefined
  private lastEmittedChainId: string | undefined

  constructor(options: InjectedCaipAdapterOptions) {
    super({ namespace: options.namespace as ChainNamespace })

    this.options = options
    this.entries = new Map(
      options.wallets.map(wallet => {
        const provider = createInjectedProvider(wallet.getProvider, {
          connectorId: wallet.connector.id,
          timeoutMs: options.providerTimeoutMs,
        })
        return [wallet.connector.id, { wallet, provider, invoke: injectedInvoke(provider) }]
      }),
    )
  }

  async setUniversalProvider(universalProvider: UniversalProvider) {
    if (!this.namespace) {
      throw new Error('InjectedCaipAdapter:setUniversalProvider - namespace is required')
    }

    this.universalProvider = universalProvider
    this.addConnector(
      new WalletConnectConnector({
        provider: universalProvider,
        caipNetworks: this.getCaipNetworks(this.namespace),
        namespace: this.namespace,
      }),
    )

    // AppKit only resets a WalletConnect account on a wallet-side disconnect when it has no adapters.
    universalProvider.on('session_delete', () => {
      if (this.isWalletConnectActive()) this.emit('disconnect')
    })
  }

  async connect(params: AdapterBlueprint.ConnectParams) {
    const entry = this.entryFor(params.id)
    const network = this.resolveNetwork(params.chainId)

    const { sessionScopes } = await createSession(entry.provider, this.buildSessionScopes())

    return this.adoptSession(
      entry,
      network,
      sessionScopes,
      `${entry.wallet.connector.name} returned no account for this chain.`,
    )
  }

  async disconnect(params?: AdapterBlueprint.DisconnectParams) {
    if (params?.id === ConstantsUtil.CONNECTOR_ID.WALLET_CONNECT) {
      await this.getWalletConnectConnector().disconnect()
      this.emit('disconnect')

      return { connections: this.connections }
    }

    const entry = params?.id === undefined ? this.active : this.entries.get(params.id)

    if (entry) {
      try {
        await revokeSession(entry.provider)
      } catch {
        // Disconnect locally even when the wallet cannot revoke the session.
      }

      this.onDisconnect(entry.wallet.connector.id)

      if (entry === this.active) {
        this.unsubscribeFromWalletEvents()
        this.active = undefined
        this.lastEmittedAccountId = undefined
        this.lastEmittedChainId = undefined
      }
    }

    return { connections: this.connections }
  }

  async getAccounts() {
    return {
      accounts: this.connections.flatMap(connection =>
        connection.accounts.map(account => {
          const caipAddress =
            account.caipAddress ?? toCaipAddress(connection.caipNetwork, account.address)

          return CoreHelperUtil.createAccount<ChainNamespace>({
            caipAddress,
            type: this.options.accountType ?? DEFAULT_ACCOUNT_TYPE,
            publicKey: account.publicKey,
          })
        }),
      ),
    }
  }

  // AppKit renders any non-numeric balance as zero and an absent one as loading forever.
  async getBalance({ caipNetwork }: AdapterBlueprint.GetBalanceParams) {
    const symbol = caipNetwork?.nativeCurrency.symbol ?? ''
    const readBalance = this.options.readBalance
    const entry = this.active

    if (!caipNetwork || !readBalance || !entry) return { balance: '0', symbol }

    const scope = caipNetwork.caipNetworkId
    const { methodPolicyProperty } = entry.wallet
    const units = await getSession(entry.provider)
      .then(session =>
        readBalance({
          invoke: entry.invoke,
          scope,
          policy: methodPolicyProperty
            ? readMethodPolicy(session, scope, methodPolicyProperty)
            : {},
        }),
      )
      .catch(() => undefined)
    const { decimals } = caipNetwork.nativeCurrency

    return {
      balance: units === undefined ? '0' : this.formatUnits({ decimals, value: units }),
      symbol,
    }
  }

  async syncConnectors() {
    this.addConnector(
      ...[...this.entries.values()].map(({ wallet, provider }) => ({
        id: wallet.connector.id,
        type: 'INJECTED' as const,
        name: wallet.connector.name,
        provider,
        chain: this.options.namespace as ChainNamespace,
        chains: this.getCaipNetworks(this.namespace),
        info: {
          name: wallet.connector.name,
          rdns: wallet.connector.rdns,
          uuid: wallet.connector.id,
        },
      })),
    )
  }

  syncConnections() {
    return Promise.resolve()
  }

  async syncConnection(params: AdapterBlueprint.SyncConnectionParams) {
    const entry = this.entryFor(params.id)
    const network = this.resolveNetwork(params.chainId)

    const { sessionScopes } = await getSession(entry.provider)

    return this.adoptSession(entry, network, sessionScopes, 'No existing session to restore.')
  }

  async signMessage(params: AdapterBlueprint.SignMessageParams) {
    if (this.universalProvider && this.isWalletConnectActive()) {
      const scope = ChainController.getActiveCaipNetwork(this.namespace)?.caipNetworkId

      if (!scope) throw new Error('WalletConnect network is missing')

      // A WalletConnect account is a Liquid address, never an account id.
      return this.signMessageWith(
        scope,
        undefined,
        walletConnectInvoke(this.universalProvider),
        params,
      )
    }

    const entry = this.requireActive()
    const caipNetwork = this.getConnection({
      connectors: this.connectors,
      connections: this.connections,
      connectorId: entry.wallet.connector.id,
    })?.caipNetwork

    if (!caipNetwork) throw new Error(`${entry.wallet.connector.name} connection is missing`)

    return this.signMessageWith(
      caipNetwork.caipNetworkId,
      this.lastEmittedAccountId,
      entry.invoke,
      params,
    )
  }

  private async signMessageWith(
    scope: string,
    accountId: string | undefined,
    invoke: CaipInvoke,
    params: AdapterBlueprint.SignMessageParams,
  ) {
    if (this.options.signMessage) {
      return this.options.signMessage({
        scope,
        accountId,
        address: params.address,
        message: params.message,
        invoke,
      })
    }

    const result = await invoke<{ signature: string } | string>(scope, 'signMessage', {
      address: params.address,
      message: params.message,
    })

    return { signature: typeof result === 'string' ? result : result.signature }
  }

  async estimateGas(): Promise<never> {
    throw this.unsupported('estimateGas')
  }

  async sendTransaction(): Promise<never> {
    throw this.unsupported('sendTransaction')
  }

  async writeContract(): Promise<never> {
    throw this.unsupported('writeContract')
  }

  async writeSolanaTransaction(): Promise<never> {
    throw this.unsupported('writeSolanaTransaction')
  }

  parseUnits({ decimals, value }: AdapterBlueprint.ParseUnitsParams) {
    const [whole = '', fraction = '', extra] = value.trim().split('.')

    if (
      extra !== undefined ||
      !/^\d*$/.test(whole + fraction) ||
      whole + fraction === '' ||
      fraction.length > decimals
    ) {
      throw new Error(`${value} is not an amount with at most ${decimals} decimals.`)
    }

    return BigInt(whole + fraction.padEnd(decimals, '0'))
  }

  formatUnits({ decimals, value }: AdapterBlueprint.FormatUnitsParams) {
    const digits = (value < 0n ? -value : value).toString().padStart(decimals + 1, '0')
    const whole = digits.slice(0, digits.length - decimals)
    const fraction = digits.slice(digits.length - decimals).replace(/0+$/, '')

    return `${value < 0n ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`
  }

  getWalletConnectProvider(params: AdapterBlueprint.GetWalletConnectProviderParams) {
    return params.provider
  }

  async getCapabilities() {
    return {
      methods: [...this.options.methods],
    }
  }

  async addChain(params: AddChainParams): Promise<{ chainId: string }> {
    return addChainRpc(this.requireActive().provider, params)
  }

  async switchChain(chainId: string): Promise<{ chainId: string }> {
    return switchChainRpc(this.requireActive().provider, chainId)
  }

  async grantPermissions(): Promise<never> {
    throw this.unsupported('grantPermissions')
  }

  async revokePermissions(): Promise<Hex> {
    throw this.unsupported('revokePermissions')
  }

  async walletGetAssets() {
    return {}
  }

  private entryFor(connectorId: string): WalletEntry {
    const entry = this.entries.get(connectorId)

    if (!entry) throw new Error(`Unsupported connector: ${connectorId}`)

    return entry
  }

  private requireActive(): WalletEntry {
    if (!this.active) {
      throw new Error(`No ${this.options.namespace} wallet is connected.`)
    }

    return this.active
  }

  private async adoptSession(
    entry: WalletEntry,
    network: CaipNetwork,
    sessionScopes: Caip25Scopes,
    noAccount: string,
  ) {
    const accountIdentifier = sessionScopes[network.caipNetworkId]?.accounts?.[0]

    if (!accountIdentifier) throw new Error(noAccount)

    const { id } = parseCaipAccountId(accountIdentifier)
    const connectorId = entry.wallet.connector.id

    this.active = entry
    this.onConnect(
      [
        {
          address: id,
          chainId: network.id,
          chainNamespace: this.options.namespace as ChainNamespace,
        },
      ],
      connectorId,
    )

    await this.subscribeToWalletEvents(entry, {
      accountId: id,
      chainId: network.id,
    })

    return {
      id: connectorId,
      type: 'INJECTED' as const,
      provider: entry.provider,
      chainId: network.id,
      address: id,
      accounts: [] as [],
    }
  }

  private isWalletConnectActive(): boolean {
    return ProviderController.getProviderId(this.namespace) === 'WALLET_CONNECT'
  }

  private unsupported(method: string): Error {
    const name = this.active?.wallet.connector.name ?? 'The injected wallet'

    return new Error(
      `${name} does not support AppKit's ${method}. ` +
        "Invoke the wallet's own methods through the provider instead.",
    )
  }

  private async subscribeToWalletEvents(
    entry: WalletEntry,
    seed: { accountId: string; chainId: string | number },
  ) {
    this.lastEmittedAccountId = seed.accountId
    this.lastEmittedChainId = seed.chainId.toString()

    this.unsubscribeFromWalletEvents()

    let raw: RawInjectedProvider
    try {
      raw = await waitForProvider(entry.wallet.getProvider, this.options.providerTimeoutMs)
    } catch {
      return // Provider not on the page; nothing to bridge (a later connect re-subscribes).
    }

    const subscribe = raw.on
    if (!subscribe) return // Wallet exposes no event channel.

    for (const eventName of WALLET_BRIDGE_EVENTS) {
      const unsubscribe = subscribe({
        event: eventName,
        listener: payload => {
          void this.handleWalletEvent(entry, payload)
        },
      })

      if (unsubscribe) this.walletEventUnsubscribers.push(unsubscribe)
    }
  }

  private unsubscribeFromWalletEvents() {
    for (const unsubscribe of this.walletEventUnsubscribers) {
      try {
        unsubscribe()
      } catch {
        // One failing listener must not keep the others subscribed.
      }
    }

    this.walletEventUnsubscribers = []
  }

  private async handleWalletEvent(entry: WalletEntry, payload: unknown) {
    if (entry !== this.active) return // Another wallet took over the namespace.

    let sessionScopes: Caip25Scopes
    try {
      ;({ sessionScopes } = await getSession(entry.provider))
    } catch {
      return // Transient read failure: keep the current view rather than flapping.
    }

    const connectorId = entry.wallet.connector.id
    const network = this.resolveNetworkForEvent(connectorId, payload)
    const accountIdentifier = sessionScopes[network.caipNetworkId]?.accounts?.[0]

    if (!accountIdentifier) {
      if (this.lastEmittedAccountId !== undefined) {
        this.lastEmittedAccountId = undefined
        this.lastEmittedChainId = undefined
        this.onDisconnect(connectorId)
      }

      return
    }

    const { id: accountId } = parseCaipAccountId(accountIdentifier)
    const nextChainId = network.id.toString()
    const chainChanged =
      this.lastEmittedChainId !== undefined && nextChainId !== this.lastEmittedChainId
    const accountChanged = accountId !== this.lastEmittedAccountId

    if (!chainChanged && !accountChanged) return // Nothing AppKit doesn't already know.

    this.lastEmittedAccountId = accountId
    this.lastEmittedChainId = nextChainId

    if (chainChanged) {
      this.emit('switchNetwork', { chainId: network.id })
    }

    this.onConnect(
      [
        {
          address: accountId,
          chainId: network.id,
          chainNamespace: this.options.namespace as ChainNamespace,
        },
      ],
      connectorId,
    )
  }

  private resolveNetworkForEvent(connectorId: string, payload: unknown): CaipNetwork {
    const eventChainId = extractEventChainId(payload)

    if (eventChainId) {
      const reference = eventChainId.includes(':')
        ? eventChainId.slice(eventChainId.lastIndexOf(':') + 1)
        : eventChainId
      const match = this.resolveNetworks().find(
        network =>
          network.caipNetworkId === eventChainId ||
          network.id.toString() === eventChainId ||
          network.id.toString() === reference,
      )

      if (match) return match
    }

    const activeNetwork = this.getConnection({
      connectors: this.connectors,
      connections: this.connections,
      connectorId,
    })?.caipNetwork

    return activeNetwork ?? this.resolveNetwork(this.lastEmittedChainId)
  }

  private buildSessionScopes(): Caip25Scopes {
    const notifications = [...(this.options.notifications ?? [])]

    return Object.fromEntries(
      this.resolveNetworks().map(network => [
        network.caipNetworkId,
        {
          methods: [...this.options.methods],
          notifications,
        },
      ]),
    )
  }

  private resolveNetworks(): readonly CaipNetwork[] {
    return this.options.networks ?? this.getCaipNetworks(this.namespace)
  }

  private resolveNetwork(chainId: number | string | undefined): CaipNetwork {
    const networks = this.resolveNetworks()
    const network = networks.find(item => item.id.toString() === chainId?.toString()) ?? networks[0]

    if (!network) throw new Error(`No ${this.options.namespace} network configured`)

    return network
  }
}

function extractEventChainId(payload: unknown): string | undefined {
  if (typeof payload === 'string') return payload

  if (payload && typeof payload === 'object' && 'chainId' in payload) {
    const { chainId } = payload as { chainId?: unknown }
    if (typeof chainId === 'string') return chainId
    if (typeof chainId === 'number') return chainId.toString()
  }

  return undefined
}

// AppKit calls an account's id its "address"; for Liquid the id names a descriptor wallet, not an address.
function parseCaipAccountId(accountIdentifier: string): {
  id: string
  scope: string
} {
  const separator = accountIdentifier.lastIndexOf(':')

  if (separator <= 0) {
    throw new Error(`Invalid CAIP account identifier: ${accountIdentifier}`)
  }

  return {
    id: accountIdentifier.slice(separator + 1),
    scope: accountIdentifier.slice(0, separator),
  }
}

function toCaipAddress(network: CaipNetwork | undefined, accountId: string): CaipAddress {
  if (!network) throw new Error('Cannot build CAIP address without network')

  return `${network.caipNetworkId}:${accountId}` as CaipAddress
}
