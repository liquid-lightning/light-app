import type { EmberNodeLike, NotedAssetKind } from '@repo/liquid-native'

import { WRAPPED_NATIVE_ASSET } from './wrappedAssetInvoice'

/**
 * The asset the asset plugins noted per payment hash, under `assetchan/<kind>/<hash>` in the
 * node's datastore (light-app `noted_assets`, `core/src/lib.rs:1370-1390`): `Invoice` for asset
 * invoices, `Pay` for asset payments. A node without those plugins has no entries.
 */
export async function readNotedAssets(
  node: Pick<EmberNodeLike, 'datastoreAssets'>,
  kind: NotedAssetKind,
): Promise<ReadonlyMap<string, string>> {
  const noted = await node.datastoreAssets(kind)

  return new Map(noted.map(({ asset, paymentHash }) => [paymentHash, asset]))
}

/** The provider asset of a payment hash: its noted asset, or the native one when none is noted. */
export function notedAssetOf(noted: ReadonlyMap<string, string>, paymentHash: string): string {
  return noted.get(paymentHash) ?? WRAPPED_NATIVE_ASSET
}
