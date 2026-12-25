import { describe, expect, test } from 'bun:test'

import { activityOfAsset, readAssetBalances, readWalletActivity } from './readWalletData'

const LBTC = 'aa'.repeat(32)
const TOKEN = 'cc'.repeat(32)
const OTHER = 'dd'.repeat(32)

const owned = (asset: string, value: bigint, explicit: boolean) => ({
  unblinded: () => ({
    asset: () => asset,
    isExplicit: () => explicit,
    value: () => value,
  }),
})

const foreign = undefined

function walletTx(
  txid: string,
  {
    balance = [],
    inputs = [],
    outputs = [],
  }: { balance?: [string, bigint][]; inputs?: unknown[]; outputs?: unknown[] },
) {
  return {
    balance: () => new Map(balance),
    fee: () => 100n,
    inputs: () => inputs,
    outputs: () => outputs,
    timestamp: () => 1_700_000_000,
    txid: () => ({ toString: () => txid }),
  }
}

const wollet = (txs: unknown[]) => ({ transactions: () => txs }) as never

describe('activity for coins that are not blinded', () => {
  test('an explicit receive shows up', () => {
    const activity = activityOfAsset(
      readWalletActivity(
        wollet([
          walletTx('a', { inputs: [foreign], outputs: [owned(LBTC, 100_000n, true), foreign] }),
        ]),
      ),
      LBTC,
    )

    expect(activity).toMatchObject([
      { changes: [{ amountSats: '100000', rawAssetId: LBTC }], txid: 'a' },
    ])
  })

  test('spending an explicit coin shows up as sent', () => {
    const activity = activityOfAsset(
      readWalletActivity(
        wollet([
          walletTx('b', { inputs: [owned(LBTC, 100_000n, true)], outputs: [foreign, foreign] }),
        ]),
      ),
      LBTC,
    )

    expect(activity).toMatchObject([
      { changes: [{ amountSats: '-100000', rawAssetId: LBTC }], txid: 'b' },
    ])
  })

  test('explicit and confidential amounts add up in one transaction', () => {
    const activity = activityOfAsset(
      readWalletActivity(
        wollet([
          walletTx('c', {
            balance: [[LBTC, 5_000n]],
            outputs: [owned(LBTC, 5_000n, false), owned(LBTC, 2_000n, true)],
          }),
        ]),
      ),
      LBTC,
    )

    expect(activity).toMatchObject([{ changes: [{ amountSats: '7000', rawAssetId: LBTC }] }])
  })

  test('explicit coins of another asset are not counted', () => {
    const activity = activityOfAsset(
      readWalletActivity(wollet([walletTx('d', { outputs: [owned(TOKEN, 500n, true)] })])),
      LBTC,
    )

    expect(activity).toEqual([])
  })
})

describe('the wallet’s balance per asset', () => {
  test('keeps an asset spent to the last unit at zero, whichever way it came', () => {
    const spent = wollet([
      walletTx('f', { balance: [[TOKEN, 21n]] }),
      walletTx('g', { balance: [[TOKEN, -21n]], outputs: [owned(OTHER, 500n, true)] }),
      walletTx('h', { inputs: [owned(OTHER, 500n, true)] }),
    ])
    const balances = readAssetBalances(
      { balance: () => new Map([[LBTC, 700n]]), explicitUtxos: () => [] } as never,
      readWalletActivity(spent),
    )

    expect(Object.fromEntries(balances)).toEqual({ [LBTC]: 700n, [OTHER]: 0n, [TOKEN]: 0n })
  })
})

describe('activity across the account', () => {
  test('lists every asset a transaction changes', () => {
    const activity = readWalletActivity(
      wollet([
        walletTx('e', {
          balance: [
            [LBTC, -1_200n],
            [TOKEN, 21n],
          ],
        }),
      ]),
    )

    expect(activity).toMatchObject([
      {
        changes: [
          { amountSats: '-1200', rawAssetId: LBTC },
          { amountSats: '21', rawAssetId: TOKEN },
        ],
        txid: 'e',
      },
    ])
  })
})
