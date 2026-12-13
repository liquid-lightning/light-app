import type {
  NetworkLike,
  SecretKeyLike,
  SignerLike,
  TransactionLike,
  WolletDescriptorLike,
  WolletLike,
} from '@repo/liquid-native'

export type FundedWallet = {
  descriptor: WolletDescriptorLike
  funding: TransactionLike
  network: NetworkLike
  signer: SignerLike
  wollet: WolletLike
}

export type PsetOutputDraft = {
  asset: string
  amount: bigint
  scriptPubkey: Uint8Array
  blindingPubkey?: Uint8Array
  blinderIndex?: number
}

/** The offline fixtures of `packages/liquid-native/test/fixtures.ts` this slice's tests use. */
export type LiquidNativeHostFixtures = {
  ABANDON: string
  ABANDON_SLIP77: string
  FUNDING_TX_HEX: string
  REGTEST_POLICY_ASSET: string
  encodePsetV2(
    inputs: { txid: string; vout: number; witnessUtxo: Uint8Array }[],
    outputs: PsetOutputDraft[],
  ): string
  explicitTxOut(asset: string, value: bigint, scriptPubkey: Uint8Array): Uint8Array
  fromHex(text: string): Uint8Array
  fundedRegtestWallet(): FundedWallet
  slip77BlindingKey(master: string, scriptPubkey: Uint8Array): SecretKeyLike
  txOutHexes(transactionHex: string): string[]
}

/**
 * Loads the liquid-native host fixtures (an abandon wallet funded on regtest without a server,
 * a PSET encoder). Like `loadLiquidNativeHost`, loaded at runtime because they import the
 * gitignored generated bindings. Tests only.
 */
export async function loadHostFixtures(): Promise<LiquidNativeHostFixtures> {
  const url = new URL('../../../../../../../liquid-native/test/fixtures.ts', import.meta.url)

  return (await import(url.href)) as LiquidNativeHostFixtures
}
