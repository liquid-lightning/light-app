import { createAppKit } from '@reown/appkit'
import { SolanaAdapter } from '@reown/appkit-adapter-solana'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
// Loaded with a dynamic import: AppKit and its adapters stay out of the
// initial bundle and load right after first paint.
import { LiquidAdapter, liquidUniversalProviderConfigOverride } from '@repo/appkit-injected-adapter'

import { config } from '@config'

import { evmNetworks, liquidNetworks, solanaNetworks } from './networks'

const projectId = config.VITE_REOWN_PROJECT_ID

const wagmiAdapter = new WagmiAdapter({ networks: evmNetworks, projectId })

export const wagmiConfig = wagmiAdapter.wagmiConfig

export const appKit = createAppKit({
  // LiquidAdapter owns the `bip122` namespace (Liquid through WalletConnect
  // wallets): AppKit keeps one adapter per namespace, so AppKit's
  // BitcoinAdapter cannot be registered next to it.
  adapters: [wagmiAdapter, new SolanaAdapter(), new LiquidAdapter({ networks: liquidNetworks })],
  networks: [...evmNetworks, ...solanaNetworks, ...liquidNetworks],
  projectId,
  // WalletConnect wallets are asked for the Liquid methods, events and chains,
  // not AppKit's Bitcoin defaults.
  universalProviderConfigOverride: liquidUniversalProviderConfigOverride,
  metadata: {
    name: config.VITE_APP_NAME,
    // TODO: share one app description (env) with index.html and the manifest;
    // wallets show `name` and `description` together.
    description: config.VITE_APP_NAME,
    url: window.origin,
    // Wallets render this as a square avatar, and native mobile wallets often
    // cannot draw SVG: use the square PNG, not the wide logo.
    icons: [`${window.origin}/branding/android-chrome-512x512.png`],
  },
  enableCoinbase: false,
  allowUnsupportedChain: true,
  allWallets: 'HIDE',
  features: {
    analytics: false,
    email: false,
    socials: false,
  },
})
