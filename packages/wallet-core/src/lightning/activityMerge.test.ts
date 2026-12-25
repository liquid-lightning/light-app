import { expect, test } from 'bun:test'

import type { ActivityEntry, ActivityPage } from '../wallet/types'
import { mergeActivityPage, type MergedActivityItem } from './activityMerge'
import type { LightningActivityItem, LightningPaymentDetail } from './contract'

const wallet = (txid: string, timestamp: number | null): ActivityEntry => ({
  changes: [],
  fee: '0',
  timestamp,
  txid,
})

const payment = (
  paymentHash: string,
  at: number,
  status: LightningPaymentDetail['status'] = 'complete',
): LightningActivityItem => ({
  at,
  detail: {
    amount: '1000',
    bolt11: null,
    bolt12: null,
    completedAt: null,
    createdAt: at,
    description: null,
    destination: null,
    fee: null,
    parts: null,
    paymentHash,
    preimage: null,
    assetId: 'aa',
    routing: false,
    sent: null,
    status,
  },
  kind: 'payment',
})

/** Wallet pages by cursor; timestamps in seconds. */
const PAGES: Record<string, ActivityPage> = {
  first: {
    items: [wallet('w-pending', null), wallet('w100', 100), wallet('w80', 80)],
    isScanned: true,
    nextCursor: 'second',
  },
  second: { items: [wallet('w60', 60), wallet('w40', 40)], isScanned: true, nextCursor: null },
}

const ids = (items: MergedActivityItem[]) =>
  items.map(item => {
    if (item.source === 'wallet') return item.entry.txid

    switch (item.item.kind) {
      case 'payment':
        return item.item.detail.paymentHash
      case 'bolt12-payment':
        return item.item.payment.request
      case 'invoice':
        return 'invoice'
      case 'node-transaction':
        return item.item.activity.transaction.txid
    }
  })

test('pending first, then by time; a Lightning item waits until the wallet pages reach its time', async () => {
  const lightning = [
    payment('l90', 90_000),
    payment('l50', 50_000),
    payment('l-pending', 1, 'pending'),
    payment('l10', 10_000),
  ]
  const loadWalletPage = async (cursor: string | null) => PAGES[cursor ?? 'first']!

  const first = await mergeActivityPage({
    cursor: null,
    lightning,
    loadWalletPage,
    walletTxids: new Set(),
  })

  expect(ids(first.items)).toEqual(['w-pending', 'l-pending', 'w100', 'l90', 'w80'])
  expect(first.nextCursor).not.toBeNull()

  const second = await mergeActivityPage({
    cursor: first.nextCursor,
    lightning,
    loadWalletPage,
    walletTxids: new Set(),
  })

  // The wallet has no next page: every remaining Lightning item follows.
  expect(ids(second.items)).toEqual(['w60', 'l50', 'w40', 'l10'])
  expect(second.nextCursor).toBeNull()
})

test('a Lightning list read anew between pages neither skips nor repeats older items', async () => {
  const loadWalletPage = async (cursor: string | null) => PAGES[cursor ?? 'first']!
  const before = [
    payment('l-pending', 1, 'pending'),
    payment('l90', 90_000),
    payment('l85', 85_000),
    payment('l50', 50_000),
  ]
  const first = await mergeActivityPage({
    cursor: null,
    lightning: before,
    loadWalletPage,
    walletTxids: new Set(),
  })

  expect(ids(first.items)).toEqual(['w-pending', 'l-pending', 'w100', 'l90', 'l85', 'w80'])

  // Meanwhile the pending payment completed and a new one arrived: both are newer than the
  // page boundary, so they show when the feed reloads from the top, not here.
  const after = [
    payment('l-new', 200_000),
    payment('l-pending', 99_000),
    payment('l90', 90_000),
    payment('l85', 85_000),
    payment('l50', 50_000),
  ]
  const second = await mergeActivityPage({
    cursor: first.nextCursor,
    lightning: after,
    loadWalletPage,
    walletTxids: new Set(),
  })

  expect(ids(second.items)).toEqual(['w60', 'l50', 'w40'])
})

test('a node transaction of a wallet move shows only on the wallet’s entry, on whichever page', async () => {
  const move = {
    activity: {
      amount: '1000',
      assetId: 'aa',
      kind: 'move',
      transaction: { assets: null, blockHeight: 5, lightning: null, time: null, txid: 'w60' },
    },
    at: 95_000,
    kind: 'node-transaction',
  } satisfies LightningActivityItem
  const loadWalletPage = async (cursor: string | null) => PAGES[cursor ?? 'first']!
  const first = await mergeActivityPage({
    cursor: null,
    lightning: [move],
    loadWalletPage,
    walletTxids: new Set(['w60']),
  })
  const second = await mergeActivityPage({
    cursor: first.nextCursor,
    lightning: [move],
    loadWalletPage,
    walletTxids: new Set(['w60']),
  })

  expect(ids(first.items)).toEqual(['w-pending', 'w100', 'w80'])
  expect(ids(second.items)).toEqual(['w60', 'w40'])
  expect(second.items[0]).toMatchObject({ node: move.activity, source: 'wallet' })
})

test('a BOLT12 payment not listed yet and an unconfirmed node transaction count as pending', async () => {
  const transaction = (txid: string, blockHeight: number | null, at: number) =>
    ({
      activity: {
        amount: '1000',
        assetId: 'aa',
        kind: 'move',
        transaction: { assets: null, blockHeight, lightning: null, time: null, txid },
      },
      at,
      kind: 'node-transaction',
    }) satisfies LightningActivityItem
  const lightning: LightningActivityItem[] = [
    payment('l90', 90_000),
    transaction('t-confirmed', 5, 95_000),
    transaction('t-unconfirmed', null, 1),
    {
      at: 2,
      kind: 'bolt12-payment',
      payment: {
        amount: '1000',
        assetId: 'aa',
        createdAt: 2,
        description: 'coffee',
        request: 'lno1offer',
        status: 'routing',
      },
    },
  ]
  const first = await mergeActivityPage({
    cursor: null,
    lightning,
    loadWalletPage: async (cursor: string | null) => PAGES[cursor ?? 'first']!,
    walletTxids: new Set(),
  })

  expect(ids(first.items)).toEqual([
    'w-pending',
    'lno1offer',
    't-unconfirmed',
    'w100',
    't-confirmed',
    'l90',
    'w80',
  ])
})

test('a wallet page of pending items only lets no confirmed Lightning item through yet', async () => {
  const lightning = [payment('l90', 90_000)]
  const pages: Record<string, ActivityPage> = {
    first: { items: [wallet('w-pending', null)], isScanned: true, nextCursor: 'second' },
    second: { items: [wallet('w10', 10)], isScanned: true, nextCursor: null },
  }
  const loadWalletPage = async (cursor: string | null) => pages[cursor ?? 'first']!

  const first = await mergeActivityPage({
    cursor: null,
    lightning,
    loadWalletPage,
    walletTxids: new Set(),
  })
  const second = await mergeActivityPage({
    cursor: first.nextCursor,
    lightning,
    loadWalletPage,
    walletTxids: new Set(),
  })

  expect(ids(first.items)).toEqual(['w-pending'])
  expect(ids(second.items)).toEqual(['l90', 'w10'])
})
