import { describe, expect, test } from 'bun:test'

import type { PortfolioAsset } from '../../../wallet/types'
import { readKnownAssets } from './confirmationFacts'

const CHAIN_ID = `bip122:${'12'.repeat(16)}`
const POLICY = 'aa'.repeat(32)
const LISTED = 'bb'.repeat(32)
const UNLISTED = 'cc'.repeat(32)

const asset = (rawAssetId: string, verified: boolean): PortfolioAsset => ({
  amount: '1',
  assetId: `${CHAIN_ID}/elip144:${rawAssetId}`,
  decimals: verified ? 2 : 0,
  details: { isNative: false, issuerDomain: null, verified },
  family: 'liquid',
  isNative: false,
  name: verified ? 'Tether USD' : 'Unknown asset',
  symbol: verified ? 'USDt' : 'cccc…cccc',
})

describe('the assets a confirmation can name', () => {
  test('leave out an asset the registry does not list, so it reads as unknown, in raw units', async () => {
    const known = await readKnownAssets(
      {
        readPortfolioSnapshot: async () => ({
          data: { assets: [asset(LISTED, true), asset(UNLISTED, false)] },
        }),
      },
      { accountGroupId: 'account-group:1', chainId: CHAIN_ID, rawPolicyAssetId: POLICY } as never,
    )

    expect(Object.keys(known).sort()).toEqual([POLICY, LISTED].sort())
    expect(known[LISTED]).toEqual({ decimals: 2, ticker: 'USDt' })
  })
})
