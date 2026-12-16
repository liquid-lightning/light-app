import type { PsetLike, WolletLike } from '@repo/wallet-native'

import type { WalletNative, Logger } from '../../../../../ports'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
} from '../../../../../wallet-rpc/errors'
import type {
  LiquidWalletAccount,
  LiquidWalletBackend,
} from '../../../application/backends/LiquidWalletBackend'
import type { LiquidSignPsetReview } from '../../../domain/pset/types'
import { blindPset } from './blindPset'
import { getLwkImplementation } from './getLwkImplementation'
import { invalidPset, PsetMaps } from './PsetMaps'
import type { LiquidSentTransactions } from './sentTransactions'
import { WalletCoins } from './WalletCoins'

const SIGHASH_ALL = 1

export type SignPsetDependencies = {
  logger: Logger
  sentTransactions: LiquidSentTransactions
}

export async function blindAndInspectPset(
  account: LiquidWalletAccount,
  psetBase64: string,
): Promise<LiquidSignPsetReview> {
  const { lwk, wollet } = getLwkImplementation(account)
  const coins = WalletCoins.of(wollet)
  const pset = await wollet.addDetails(new lwk.Pset(psetBase64))
  const blindedPset = await blindPset(lwk, wollet, coins, pset)
  // An output the dapp sent explicit keeps true values, or the wallet blinded those values itself.
  const verifiable = PsetMaps.parse(psetBase64).outputs.map(output => output.isExplicit)
  return inspectPset(lwk, wollet, coins, blindedPset, verifiable)
}

async function inspectPset(
  lwk: WalletNative,
  wollet: WolletLike,
  coins: WalletCoins,
  pset: PsetLike,
  verifiable: boolean[],
): Promise<LiquidSignPsetReview> {
  const inputs = pset.inputs()
  const outputs = pset.outputs()
  const explicitBalances = new Map<string, bigint>()
  const add = (asset: string, amount: bigint) => {
    explicitBalances.set(asset, (explicitBalances.get(asset) ?? 0n) + amount)
  }
  const review = await markOwnership(lwk, wollet, pset.toString())
  const ownedOutputs = review.outputs.map(output => output.isOwned)
  const spent = review.inputs.map(input => {
    if (!input.isOwned) {
      const prevout = input.explicitPrevout
      return { amount: prevout?.value.toString(), asset: prevout?.asset, owned: false }
    }
    const coin = coins.find(input.outpoint)
    if (!coin) throw invalidPset('PSET spends a wallet output the wallet does not hold.')
    add(coin.rawAssetId, -BigInt(coin.amountSats))
    input.disown()
    return { amount: coin.amountSats, asset: coin.rawAssetId, owned: true }
  })
  for (const [index, output] of review.outputs.entries()) {
    if (!output.isOwned || !output.isExplicit) continue
    const amount = outputs[index]!.amount()
    const asset = outputs[index]!.asset()
    if (amount === undefined || !asset) throw invalidPset('PSET output lacks its amount.')
    add(asset, amount)
    output.disown()
  }
  const details = await wollet.psetDetails(new lwk.Pset(review.toString()))
  const balance = details.balance()
  const issuances = details.inputsIssuances()
  const netBalances = new Map(balance.balances())
  for (const [asset, amount] of explicitBalances) {
    netBalances.set(asset, (netBalances.get(asset) ?? 0n) + amount)
  }
  const addresses = new Map<number, string>()
  for (const recipient of balance.recipients()) {
    const address = recipient.address()
    if (address) addresses.set(recipient.vout(), address.toString())
  }
  return {
    pset: pset.toString(),
    inputs: inputs.map((input, index) => ({
      ...spent[index]!,
      index,
      sighashType: input.sighash() ?? SIGHASH_ALL,
    })),
    fees: Array.from(balance.fees(), ([asset, amount]) => ({
      asset,
      amount: amount.toString(),
    })),
    netEffect: Array.from(netBalances, ([asset, amount]) => ({
      asset,
      amount: amount.toString(),
    })).filter(entry => entry.amount !== '0'),
    issuances: issuances.flatMap((issuance, index) => {
      const asset = issuance.asset()
      if (!asset || !(issuance.isIssuance() || issuance.isReissuance())) return []
      const issued = review.inputs[index]!.issued
      return [
        {
          amount: issued.amount?.toString(),
          asset,
          index,
          kind: issuance.isReissuance() ? ('reissuance' as const) : ('issuance' as const),
          token: issuance.token(),
          tokenAmount: issued.tokens?.toString(),
        },
      ]
    }),
    outputs: outputs.map((output, index) => {
      const verified = verifiable[index] === true
      return {
        address: addresses.get(index),
        amount: verified ? output.amount()?.toString() : undefined,
        asset: verified ? output.asset() : undefined,
        index,
        owned: ownedOutputs[index]!,
        script: output.scriptPubkey().toString(),
      }
    }),
  }
}

export async function signPset(
  { logger, sentTransactions }: SignPsetDependencies,
  account: LiquidWalletAccount,
  params: Parameters<LiquidWalletBackend['signPset']>[1],
  signedFor: Parameters<LiquidWalletBackend['signPset']>[2],
) {
  const { lwk, signer, wollet } = getLwkImplementation(account)
  try {
    const reviewed = PsetMaps.parse(params.reviewedPset)
    const inputCount = reviewed.inputs.length

    if (params.signInputs.length === 0) {
      throw invalidPset('The dapp listed no inputs to sign.')
    }

    for (const input of params.signInputs) {
      if (input.index >= inputCount) {
        throw new WalletRpcResourceUnavailableError(
          'The dapp asked to sign an input the transaction does not have.',
          {
            inputCount,
            requestedIndex: input.index,
          },
          WALLET_RPC_ERROR_REASONS.INVALID_PSET_REQUEST,
        )
      }
    }

    // The signer sees only the key paths the wallet adds itself, never ones the dapp wrote.
    const signing = new lwk.Pset((await markOwnership(lwk, wollet, params.reviewedPset)).toString())
    // The review refused every sighash the dapp did not declare, so each one left was shown and declared.
    const signed = await signer.signWithOptions(signing, lwk.SignOptions.dangerousAllowAnySighash())
    const signatures = PsetMaps.parse(signed.toString())

    for (const { index } of params.signInputs) {
      const input = reviewed.inputs[index]!

      input.adoptSignatures(signatures.inputs[index]!)

      if (input.signatures.size === 0) {
        throw new WalletRpcResourceUnavailableError(
          `The wallet cannot sign the input at index ${index}.`,
          { requestedIndex: index },
          WALLET_RPC_ERROR_REASONS.INVALID_PSET_REQUEST,
        )
      }
    }

    let pset = new lwk.Pset(reviewed.toString())
    let txid: string | undefined

    if (params.broadcast) {
      pset = await wollet.finalize(pset)
      txid = await sentTransactions.broadcast(
        account,
        (await pset.extractTx()).toString(),
        signedFor,
      )
    } else {
      await sentTransactions.remember(account, (await pset.extractTx()).toString(), signedFor)
    }

    return {
      pset: pset.toString(),
      txid,
    }
  } catch (error) {
    if (error instanceof WalletRpcResourceUnavailableError) {
      throw error
    }

    logger.error('[liquid] signPset failed', error)

    const failure = new WalletRpcResourceUnavailableError(
      params.broadcast
        ? 'Could not sign and broadcast the transaction.'
        : 'Could not sign the transaction.',
      undefined,
      params.broadcast
        ? WALLET_RPC_ERROR_REASONS.WALLET_PSET_BROADCAST_FAILED
        : WALLET_RPC_ERROR_REASONS.WALLET_PSET_SIGNING_FAILED,
    )
    failure.cause = error
    throw failure
  }
}

async function markOwnership(
  lwk: WalletNative,
  wollet: WolletLike,
  psetBase64: string,
): Promise<PsetMaps> {
  const maps = PsetMaps.parse(psetBase64)
  for (const entries of [...maps.inputs, ...maps.outputs]) entries.disown()
  return PsetMaps.parse((await wollet.addDetails(new lwk.Pset(maps.toString()))).toString())
}
