import { LIQUID_MAINNET_CHAIN_ID, LIQUID_TESTNET_CHAIN_ID } from '@repo/wallet-rpc'

import type { KnownAsset } from '@/common/chain-families/chain-family-ui'

/**
 * The issued assets the app vouches for, each by its id on its network. An entry needs the
 * issuer's own page naming that id: the registry alone takes any asset whose issuer has a domain.
 */
export const knownLiquidAssets: readonly KnownAsset[] = [
  {
    // Tether: https://tether.to/en/supported-protocols/
    assetId: `${LIQUID_MAINNET_CHAIN_ID}/elip144:ce091c998b83c78bb71a632313ba3760f1763d9cfcffae02258ffa9865a37bd2`,
    symbol: 'USDt',
    token: 'usdt',
  },
  {
    // The test USDt the Liquid Testnet services trade: no `token`, it is not Tether's.
    assetId: `${LIQUID_TESTNET_CHAIN_ID}/elip144:b612eb46313a2cd6ebabd8b7a8eed5696e29898b87a43bff41c94f51acef9d73`,
    symbol: 'USDt',
  },
]
