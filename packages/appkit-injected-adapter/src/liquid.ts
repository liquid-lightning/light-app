import { defineChain } from '@reown/appkit/networks'
import {
  BIP122_NAMESPACE,
  LIQUID_MAINNET_CHAIN_ID,
  LIQUID_MAINNET_CHAIN_REFERENCE,
  LIQUID_REGTEST_CHAIN_ID,
  LIQUID_REGTEST_CHAIN_REFERENCE,
  LIQUID_TESTNET_CHAIN_ID,
  LIQUID_TESTNET_CHAIN_REFERENCE,
  LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT,
  LIQUID_WALLET_RPC_METHODS,
  type LiquidGetBalanceResult,
} from '@repo/wallet-rpc'

import { InjectedCaipAdapter } from './adapter'
import type { InjectedCaipAdapterOptions, ReadBalanceContext, SignMessageContext } from './types'

const LIQUID_NAMESPACE = BIP122_NAMESPACE

export const liquidWalletRpcMethods = Object.values(LIQUID_WALLET_RPC_METHODS)

export const liquid = defineChain({
  id: LIQUID_MAINNET_CHAIN_REFERENCE,
  caipNetworkId: LIQUID_MAINNET_CHAIN_ID,
  chainNamespace: LIQUID_NAMESPACE,
  name: 'Liquid',
  nativeCurrency: { name: 'Liquid Bitcoin', symbol: 'L-BTC', decimals: 8 },
  rpcUrls: { default: { http: ['https://blockstream.info/liquid/api'] } },
})

export const liquidTestnet = defineChain({
  id: LIQUID_TESTNET_CHAIN_REFERENCE,
  caipNetworkId: LIQUID_TESTNET_CHAIN_ID,
  chainNamespace: LIQUID_NAMESPACE,
  name: 'Liquid Testnet',
  nativeCurrency: {
    name: 'Testnet Liquid Bitcoin',
    symbol: 'tL-BTC',
    decimals: 8,
  },
  rpcUrls: {
    default: { http: ['https://blockstream.info/liquidtestnet/api'] },
  },
  testnet: true,
})

export const liquidRegtest = defineChain({
  id: LIQUID_REGTEST_CHAIN_REFERENCE,
  caipNetworkId: LIQUID_REGTEST_CHAIN_ID,
  chainNamespace: LIQUID_NAMESPACE,
  name: 'Local regtest',
  nativeCurrency: {
    name: 'Regtest Liquid Bitcoin',
    symbol: 'L-BTC',
    decimals: 8,
  },
  rpcUrls: { default: { http: ['http://127.0.0.1:3000'] } },
  testnet: true,
})

export const liquidNetworks = [liquid, liquidTestnet, liquidRegtest] as [
  typeof liquid,
  typeof liquidTestnet,
  typeof liquidRegtest,
]

/** AppKit's `universalProviderConfigOverride`: the Liquid methods and events instead of AppKit's Bitcoin defaults. */
export const liquidUniversalProviderConfigOverride = {
  methods: { [LIQUID_NAMESPACE]: liquidWalletRpcMethods },
  events: {
    [LIQUID_NAMESPACE]: ['accountsChanged', 'chainChanged', LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT],
  },
  chains: {
    [LIQUID_NAMESPACE]: liquidNetworks.map(network => network.caipNetworkId),
  },
}

async function liquidSignMessage(context: SignMessageContext): Promise<{ signature: string }> {
  if (context.address === context.accountId) {
    throw new Error(
      'AppKit signs as the account id, which names a wallet account rather than a Liquid address. ' +
        "Call the wallet's signMessage with an address from getAddress or getUTXOs.",
    )
  }

  const result = await context.invoke<{ signature: string } | string>(
    context.scope,
    'signMessage',
    { address: context.address, message: context.message, protocol: 'ecdsa' },
  )

  return { signature: typeof result === 'string' ? result : result.signature }
}

async function liquidReadBalance({
  invoke,
  scope,
  policy,
}: ReadBalanceContext): Promise<bigint | undefined> {
  if (policy.getBalance !== true) return undefined

  const { balance } = await invoke<LiquidGetBalanceResult>(scope, 'getBalance')

  return BigInt(balance)
}

export type LiquidAdapterOptions = Partial<InjectedCaipAdapterOptions>

/**
 * The `bip122` adapter for Liquid wallets over WalletConnect. An injected extension (e.g. Jetty)
 * joins as an `InjectedWallet` in `wallets`.
 */
export class LiquidAdapter extends InjectedCaipAdapter {
  constructor(overrides: LiquidAdapterOptions = {}) {
    super({
      namespace: LIQUID_NAMESPACE,
      wallets: [],
      methods: liquidWalletRpcMethods,
      notifications: [LIQUID_WALLET_DESCRIPTOR_CHANGED_EVENT],
      networks: liquidNetworks,
      readBalance: liquidReadBalance,
      signMessage: liquidSignMessage,
      ...overrides,
    })
  }
}
