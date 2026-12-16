import { mainnet, polygonAmoy, sepolia, solana, solanaDevnet } from '@reown/appkit/networks'
import { liquid, liquidTestnet } from '@repo/appkit-injected-adapter'
import type { Chain } from 'viem'

import { config } from '@config'

const isProduction = config.MODE === 'production'

export const evmNetworks: [Chain, ...Chain[]] = isProduction ? [mainnet] : [sepolia, polygonAmoy]
export const solanaNetworks = isProduction ? ([solana] as const) : ([solanaDevnet] as const)
// One network per mode: a second one would let AppKit keep the dapp on it while the wallet sits
// on the other. Development runs on Liquid testnet, the network of the wallet's Lightning.
export const liquidNetworks = isProduction ? [liquid] : [liquidTestnet]
