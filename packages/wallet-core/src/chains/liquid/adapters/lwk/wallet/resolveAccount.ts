import type { AccountRegistry } from '../../../../../accounts/account-registry/AccountRegistry'
import { getWalletSeedMaterial } from '../../../../../key-manager/state/seed-material'
import type { WalletNative, Logger } from '../../../../../ports'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
} from '../../../../../wallet-rpc/errors'
import {
  liquidDescriptorWalletAccountAdapter,
  type LiquidDescriptorWalletAccountContext,
  type LiquidDescriptorWalletAccountMetadata,
} from '../../../accounts/descriptor-wallet/liquidDescriptorWalletAccountAdapter'
import type {
  LiquidWalletAccount,
  ResolveLiquidWalletAccountInput,
} from '../../../application/backends/LiquidWalletBackend'
import { toLiquidAssetId } from '../../../domain/validation'
import { createLwkBlockchainClient } from '../createLwkBlockchainClient'
import { createLwkMnemonicFromSeedMaterial } from '../createLwkMnemonic'
import { createLwkNetwork } from '../createLwkNetwork'
import type { LwkLiquidAccountImplementation } from '../types'

export type ResolveLwkAccountDependencies = {
  /** The wallet's account registry: each account is recorded in the account model through it. */
  accountRegistry: () => Pick<AccountRegistry, 'ensureChainAccount'>
  logger: Logger
  lwk: WalletNative
}

export async function createLwkLiquidAccount(
  { accountRegistry, logger, lwk }: ResolveLwkAccountDependencies,
  input: ResolveLiquidWalletAccountInput,
): Promise<LiquidWalletAccount> {
  const seedMaterial = getWalletSeedMaterial(input.keyManagerState, input.keySourceId)
  const network = createLwkNetwork(lwk, input.chain)
  const blockchainClient = createLwkBlockchainClient(lwk, input.chain, network, logger)
  const walletMnemonic = createLwkMnemonicFromSeedMaterial(lwk, seedMaterial)

  try {
    // The wallet's master signer signs every account: the descriptor's key origin carries the full
    // `m/84'/coin'/N'` path, and all accounts share the wallet's SLIP-77 master blinding key.
    const signer = new lwk.Signer(walletMnemonic, network)
    const accountGroupIndex = input.accountGroupIndex ?? 0
    const descriptor = signer.wpkhSlip77Descriptor(accountGroupIndex)
    const wollet = new lwk.Wollet(network, descriptor)
    const dwid = wollet.dwid()
    const rawPolicyAssetId = network.policyAsset()
    const policyAssetId = toLiquidAssetId(input.chain.id, rawPolicyAssetId)
    const accountIdentifier = `${input.chain.id}:${dwid}` as const

    if (input.updateKeyManagerState) {
      await input.updateKeyManagerState(state => ({
        ...state,
        accountModel: accountRegistry().ensureChainAccount<
          LiquidDescriptorWalletAccountContext,
          LiquidDescriptorWalletAccountMetadata
        >({
          accountGroupId: input.accountGroupId,
          accountModel: state.accountModel,
          accountTypeId: liquidDescriptorWalletAccountAdapter.id,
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
