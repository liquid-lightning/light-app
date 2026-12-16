import type {
  NetworkLike,
  SecretKeyLike,
  SignerLike,
  TransactionLike,
  WolletDescriptorLike,
  WolletLike,
} from '@repo/wallet-native'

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

/** The offline fixtures of `packages/wallet-native/test/fixtures.ts` this slice's tests use. */
export type WalletNativeHostFixtures = {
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
 * Loads the wallet-native host fixtures (an abandon wallet funded on regtest without a server,
 * a PSET encoder). Like `loadWalletNativeHost`, loaded at runtime because they import the
 * gitignored generated bindings. Tests only.
 */
export async function loadHostFixtures(): Promise<WalletNativeHostFixtures> {
  const url = new URL('../../../../../../../wallet-native/test/fixtures.ts', import.meta.url)

  return (await import(url.href)) as WalletNativeHostFixtures
}
