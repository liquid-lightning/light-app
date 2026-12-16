import type { AccountModelState } from '../../../../../accounts/account-registry/model/account-model'
import type { WalletNative, Logger } from '../../../../../ports'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
} from '../../../../../wallet-rpc/errors'
import type { EnsureLiquidDescriptorWalletAccountInput } from '../../../accounts/createLiquidAccountRegistry'
import type {
  LiquidWalletAccount,
  ResolveLiquidWalletAccountInput,
} from '../../../application/backends/LiquidWalletBackend'
import { toLiquidAssetId } from '../../../domain/validation'
import { createLwkBlockchainClient } from '../createLwkBlockchainClient'
import { createLwkMnemonicFromSeedMaterial } from '../createLwkMnemonic'
import { createLwkNetwork } from '../createLwkNetwork'
import { getLocalRootSeedMaterial, getSeedMaterialForKeySource } from '../getLocalRootSeedMaterial'
import type { LwkLiquidAccountImplementation } from '../types'

/** The part of `createLiquidAccountRegistry`'s instance account resolution uses. */
export type LiquidAccountRegistry = {
  ensureDescriptorWalletAccount(input: EnsureLiquidDescriptorWalletAccountInput): {
    accountModel: AccountModelState
  }
}

export type ResolveLwkAccountDependencies = {
  liquidAccountRegistry: LiquidAccountRegistry
  logger: Logger
  lwk: WalletNative
}

export async function createLwkLiquidAccount(
  { liquidAccountRegistry, logger, lwk }: ResolveLwkAccountDependencies,
  input: ResolveLiquidWalletAccountInput,
): Promise<LiquidWalletAccount> {
  const seedMaterial = input.keySourceId
    ? getSeedMaterialForKeySource(input.keyManagerState, input.keySourceId)
    : getLocalRootSeedMaterial(input.keyManagerState)
  const network = createLwkNetwork(lwk, input.chain)
  const blockchainClient = createLwkBlockchainClient(lwk, input.chain, network, logger)
  const masterMnemonic = createLwkMnemonicFromSeedMaterial(lwk, seedMaterial)

  try {
    const masterSigner = new lwk.Signer(masterMnemonic, network)
    const accountGroupIndex = input.accountGroupIndex ?? 0
    const signer =
      accountGroupIndex === 0
        ? masterSigner
        : new lwk.Signer(masterSigner.deriveBip85Mnemonic(accountGroupIndex, 12), network)
    const descriptor = signer.wpkhSlip77Descriptor(0)
    const wollet = new lwk.Wollet(network, descriptor)
    const dwid = wollet.dwid()
    const rawPolicyAssetId = network.policyAsset()
    const policyAssetId = toLiquidAssetId(input.chain.id, rawPolicyAssetId)
    const accountIdentifier = `${input.chain.id}:${dwid}` as const

    if (input.updateKeyManagerState) {
      await input.updateKeyManagerState(state => ({
        ...state,
        accountModel: liquidAccountRegistry.ensureDescriptorWalletAccount({
          accountGroupId: input.accountGroupId,
          accountModel: state.accountModel,
          chainId: input.chain.id,
          context: { dwid, policyAssetId, rawPolicyAssetId },
        }).accountModel,
      }))
    }

    const implementation: LwkLiquidAccountImplementation = {
      blockchainClient,
      lwk,
      network,
      signer,
      wollet,
    }

    return {
      accountGroupId: input.accountGroupId,
      accountGroupIndex,
      accountIdentifier,
      ...(input.keySourceId === undefined ? {} : { keySourceId: input.keySourceId }),
      chain: input.chain,
      chainId: input.chain.id,
      descriptor: descriptor.toString(),
      dwid,
      implementation,
      policyAssetId,
      rawPolicyAssetId,
    }
  } catch (error) {
    logger.error('[liquid] Failed to derive the Liquid account', error)

    const cause = error instanceof Error ? error.message : String(error)

    throw new WalletRpcResourceUnavailableError(
      `Could not derive a Liquid software wallet from the local root keyring: ${cause}`,
      undefined,
      WALLET_RPC_ERROR_REASONS.WALLET_DERIVATION_FAILED,
    )
  }
}
