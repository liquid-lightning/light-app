import { expect, test } from 'bun:test'

import type { ActivityEntry, ActivityPage } from '../accounts/types'
import { mergeActivityPage, type MergedActivityItem } from './activityMerge'
import type { LightningActivityItem, LightningPaymentDetail } from './contract'

const wallet = (txid: string, timestamp: number | null): ActivityEntry => ({
  changes: [],
  feeSats: '0',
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
    rawAssetId: 'aa',
    routing: false,
    sent: null,
    status,
    swap: null,
  },
  kind: 'payment',
})

/** Wallet pages by cursor; timestamps in seconds. */
const PAGES: Record<string, ActivityPage> = {
  first: {
    items: [wallet('w-pending', null), wallet('w100', 100), wallet('w80', 80)],
    nextCursor: 'second',
  },
  second: { items: [wallet('w60', 60), wallet('w40', 40)], nextCursor: null },
}

const all = () => true

const ids = (items: MergedActivityItem[]) =>
  items.map(item =>
    item.source === 'wallet'
      ? item.entry.txid
      : item.item.kind === 'payment'
        ? item.item.detail.paymentHash
        : 'invoice',
  )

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
    showsWalletEntry: all,
  })

  expect(ids(first.items)).toEqual(['w-pending', 'l-pending', 'w100', 'l90', 'w80'])
  expect(first.nextCursor).not.toBeNull()

  const second = await mergeActivityPage({
    cursor: first.nextCursor,
    lightning,
    loadWalletPage,
    showsWalletEntry: all,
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
    showsWalletEntry: all,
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
    showsWalletEntry: all,
  })

  expect(ids(second.items)).toEqual(['w60', 'l50', 'w40'])
})

test('wallet entries not shown still bound the page in time', async () => {
  const lightning = [payment('l90', 90_000), payment('l10', 10_000)]
  const loadWalletPage = async (cursor: string | null) => PAGES[cursor ?? 'first']!
  const showsWalletEntry = (entry: ActivityEntry) => entry.txid === 'w40'

  const first = await mergeActivityPage({
    cursor: null,
    lightning,
    loadWalletPage,
    showsWalletEntry,
  })
  const second = await mergeActivityPage({
    cursor: first.nextCursor,
    lightning,
    loadWalletPage,
    showsWalletEntry,
  })

  expect(ids(first.items)).toEqual(['l90'])
  expect(ids(second.items)).toEqual(['w40', 'l10'])
})

test('a wallet page of pending items only lets no confirmed Lightning item through yet', async () => {
  const lightning = [payment('l90', 90_000)]
  const pages: Record<string, ActivityPage> = {
    first: { items: [wallet('w-pending', null)], nextCursor: 'second' },
    second: { items: [wallet('w10', 10)], nextCursor: null },
  }
  const loadWalletPage = async (cursor: string | null) => pages[cursor ?? 'first']!

  const first = await mergeActivityPage({
    cursor: null,
    lightning,
    loadWalletPage,
    showsWalletEntry: all,
  })
  const second = await mergeActivityPage({
    cursor: first.nextCursor,
    lightning,
    loadWalletPage,
    showsWalletEntry: all,
  })

  expect(ids(first.items)).toEqual(['w-pending'])
  expect(ids(second.items)).toEqual(['l90', 'w10'])
})
