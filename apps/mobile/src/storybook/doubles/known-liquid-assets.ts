import { knownLiquidAssets as listed } from '@/common/chain-families/liquid/known-assets'
import { FUTURE_NETWORKS, tokenOn } from '@/storybook/fixtures/token-network-ids'

/**
 * The app's list of known assets with USDt on networks the wallet does not have yet: stories show
 * a token on several networks through the code that joins the real ones.
 */
export const knownLiquidAssets = [
  ...listed,
  ...FUTURE_NETWORKS.map(name => ({ assetId: tokenOn(name), symbol: 'USDt', token: 'usdt' })),
]
