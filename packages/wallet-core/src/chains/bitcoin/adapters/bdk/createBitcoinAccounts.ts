import type { BitcoinNetwork, BitcoinSignerLike } from '@repo/wallet-native'

import type { AccountRegistry } from '../../../../accounts/account-registry/AccountRegistry'
import type {
  AccountGroupId,
  KeySourceId,
} from '../../../../accounts/account-registry/model/identifiers'
import { requireAccountGroup } from '../../../../accounts/accountGroups'
import { getWalletMnemonic } from '../../../../key-manager/state/seed-material'
import type { KeyManagerStore } from '../../../../key-manager/storage/keyManagerStore'
import type { KeyManagerState } from '../../../../key-manager/types'
import type { Logger } from '../../../../ports'
import { createKeyedSerialQueue } from '../../../../shared/keyedSerialQueue'
import {
  WALLET_RPC_ERROR_REASONS,
  WalletRpcResourceUnavailableError,
} from '../../../../wallet-rpc/errors'
import {
  type BitcoinBip84AccountContext,
  bitcoinBip84AccountAdapter,
} from '../../accounts/bitcoinBip84AccountAdapter'
import {
  BITCOIN_FAMILY,
  bitcoinCoinType,
  type BitcoinChainRecord,
} from '../../chains/BitcoinChainRecord'
import type { BitcoinAccount } from './BitcoinAccount'
import { type BitcoinNative, nativeBitcoinNetwork } from './BitcoinNative'
import type { BitcoinWalletStore } from './bitcoinWalletStore'
import type { BitcoinSentTransactions } from './sentTransactions'

/** Consecutive unused addresses a full scan looks past (BIP-44's gap limit). */
const STOP_GAP = 20

/** The Bitcoin accounts of the unlocked wallet, each with its watch-only BDK wallet. */
export type BitcoinAccounts = {
  /**
   * The account group's account on `chain`, its wallet loaded from the vault (a new one the
   * first time, and after the chain's Esplora changed: it may serve another signet). Rejects for
   * an unknown account group (`unknownAccountGroupError`) and while locked.
   */
  resolve: (accountGroupId: AccountGroupId, chain: BitcoinChainRecord) => Promise<BitcoinAccount>
  /**
   * Runs `task` once every task queued earlier on the account's wallet has settled, so a scan, a
   * build and a broadcast never interleave on one wallet.
   */
  serially: <T>(account: BitcoinAccount, task: () => Promise<T>) => Promise<T>
  /**
   * Scans the account (every address up to the gap limit the first time after loading, then the
   * revealed ones), applies the transactions it holds and saves the wallet.
   */
  sync: (account: BitcoinAccount) => Promise<void>
  /** Whether the account was scanned since its wallet was loaded. */
  isScanned: (account: BitcoinAccount) => boolean
  /** `sync` unless the account `isScanned`. */
  ensureScanned: (account: BitcoinAccount) => Promise<void>
  /** Saves the wallet's state (revealed addresses, transactions) to the vault. */
  save: (account: BitcoinAccount) => Promise<void>
  /** Runs `sign` with the account's signer, derived from the wallet's phrase and wiped after. */
  withSigner: <T>(
    account: BitcoinAccount,
    sign: (signer: BitcoinSignerLike) => Promise<T>,
  ) => Promise<T>
  /**
   * Forgets the wallets of a removed account group, in memory and in the vault; a scan of one
   * still running saves nothing.
   */
  purgeAccount: (accountGroupId: AccountGroupId) => Promise<void>
}

export type BitcoinAccountsDependencies = {
  /** The wallet's account registry: each account is recorded in the account model through it. */
  accountRegistry: () => Pick<AccountRegistry, 'ensureChainAccount' | 'resolveChainAccount'>
  keyManager: Pick<KeyManagerStore, 'getUnlockedState' | 'updateUnlockedState'>
  logger: Logger
  native: BitcoinNative
  /** The session's lock announcement: the loaded wallets are forgotten. */
  onLocked: (listener: () => void) => () => void
  sentTransactions: Pick<BitcoinSentTransactions, 'applyTo'>
  store: BitcoinWalletStore
}

export function createBitcoinAccounts({
  accountRegistry,
  keyManager,
  logger,
  native,
  onLocked,
  sentTransactions,
  store,
}: BitcoinAccountsDependencies): BitcoinAccounts {
  const perWallet = createKeyedSerialQueue()
  // Per account group, then chain, while unlocked: the wallet holds the account's whole history.
  const loaded = new Map<AccountGroupId, Map<string, Promise<BitcoinAccount>>>()
  // The wallets fully scanned since they were loaded.
  const scanned = new WeakSet<object>()
  // The wallets of a removed account, or of a chain whose Esplora changed: never saved again.
  const forgotten = new WeakSet<object>()

  const forget = async (loading: Promise<BitcoinAccount> | undefined) => {
    const account = await loading?.catch(() => null)

    if (account) forgotten.add(account.wallet)
  }

  onLocked(() => loaded.clear())

  const signerOf = (
    state: KeyManagerState,
    { accountIndex, keySourceId, network }: SignerInput,
  ): BitcoinSignerLike => {
    const mnemonic = getWalletMnemonic(state, keySourceId)

    try {
      return new native.BitcoinSigner(mnemonic, network, accountIndex)
    } catch (error) {
      const failure = new WalletRpcResourceUnavailableError(
        "Could not derive the Bitcoin account from the wallet's phrase.",
        undefined,
        WALLET_RPC_ERROR_REASONS.WALLET_DERIVATION_FAILED,
      )

      failure.cause = error

      throw failure
    }
  }

  const openWallet = async (
    accountGroupId: AccountGroupId,
    chain: BitcoinChainRecord,
    { descriptors, network }: Pick<BitcoinAccount, 'descriptors' | 'network'>,
  ) => {
    const changeset = await store.load(accountGroupId, chain)

    if (changeset !== null) {
      try {
        return native.BitcoinWallet.load(changeset, descriptors, network)
      } catch (error) {
        // The saved state only caches what the chain holds: a full scan rebuilds it.
        logger.warn('[bitcoin] Could not load the saved wallet; scanning it anew', {
          chainId: chain.id,
          error,
        })
      }
    }

    return new native.BitcoinWallet(descriptors, network)
  }

  /** Records the account in the account model, once per account group and chain. */
  const recordChainAccount = async (
    accountGroupId: AccountGroupId,
    chainId: string,
    context: BitcoinBip84AccountContext,
  ) => {
    const registry = accountRegistry()
    const isRecorded = (state: KeyManagerState) =>
      registry.resolveChainAccount({
        accountGroupId,
        accountIdentifier: `${chainId}:${context.address}`,
        accountModel: state.accountModel,
        accountTypeId: bitcoinBip84AccountAdapter.id,
        family: BITCOIN_FAMILY,
        chainId,
      }) !== null

    if (isRecorded(keyManager.getUnlockedState())) return

    await keyManager.updateUnlockedState(state =>
      isRecorded(state)
        ? state
        : {
            ...state,
            accountModel: registry.ensureChainAccount<BitcoinBip84AccountContext, object>({
              accountGroupId,
              accountModel: state.accountModel,
              accountTypeId: bitcoinBip84AccountAdapter.id,
              chainId,
              context,
            }).accountModel,
          },
    )
  }

  const load = async (
    accountGroupId: AccountGroupId,
    chain: BitcoinChainRecord,
  ): Promise<BitcoinAccount> => {
    const state = keyManager.getUnlockedState()
    const group = requireAccountGroup(state.accountModel, accountGroupId)
    const accountIndex = group.groupIndex ?? 0
    const keySourceId = state.accountModel.wallets[group.walletId]?.keySourceId
    const network = nativeBitcoinNetwork(native, chain.settings.network)
    const signer = signerOf(state, { accountIndex, keySourceId, network })
    let derived: Pick<BitcoinAccount, 'address' | 'descriptors'>

    try {
      derived = {
        address: signer.address(native.BitcoinKeychain.External, 0),
        descriptors: signer.descriptors(),
      }
    } finally {
      signer.uniffiDestroy()
    }

    const path = `m/84'/${bitcoinCoinType(chain.settings.network)}'/${accountIndex}'`
    const wallet = await openWallet(accountGroupId, chain, { ...derived, network })

    await recordChainAccount(accountGroupId, chain.id, {
      accountIndex,
      address: derived.address,
      path,
    })

    return {
      ...derived,
      accountGroupId,
      accountIndex,
      chain,
      client: new native.BitcoinEsploraClient(chain.settings.esploraUrl),
      ...(keySourceId === undefined ? {} : { keySourceId }),
      network,
      path,
      wallet,
    }
  }

  const save = async (account: BitcoinAccount) => {
    if (forgotten.has(account.wallet)) return

    await store.save(account.accountGroupId, account.chain, account.wallet.changesetJson())
  }

  const resolve: BitcoinAccounts['resolve'] = async (accountGroupId, chain) => {
    const ofGroup = loaded.get(accountGroupId) ?? new Map<string, Promise<BitcoinAccount>>()

    loaded.set(accountGroupId, ofGroup)

    let loading = ofGroup.get(chain.id)

    if (!loading) {
      const started = load(accountGroupId, chain)

      loading = started
      ofGroup.set(chain.id, started)
      started.catch(() => {
        if (ofGroup.get(chain.id) === started) ofGroup.delete(chain.id)
      })
    }

    const account = await loading

    // Another Esplora may serve another network under the same id (every signet has one): the
    // wallet scanned through the previous one is forgotten, and the chain's is loaded anew.
    if (account.chain.settings.esploraUrl !== chain.settings.esploraUrl) {
      forgotten.add(account.wallet)

      if (ofGroup.get(chain.id) === loading) ofGroup.delete(chain.id)

      return resolve(accountGroupId, chain)
    }

    if (account.chain === chain) return account

    // The network's record was read again, maybe edited (name, explorer): the same wallet.
    const current = { ...account, chain }

    ofGroup.set(chain.id, Promise.resolve(current))

    return current
  }

  const sync = async (account: BitcoinAccount) => {
    try {
      if (scanned.has(account.wallet)) {
        await account.client.sync(account.wallet)
      } else {
        await account.client.fullScan(account.wallet, STOP_GAP)
        scanned.add(account.wallet)
      }
    } catch (error) {
      const failure = new WalletRpcResourceUnavailableError(
        'Could not scan the Bitcoin account.',
        { chainId: account.chain.id },
        WALLET_RPC_ERROR_REASONS.WALLET_SYNC_FAILED,
      )

      failure.cause = error

      throw failure
    }

    sentTransactions.applyTo(account)
    await save(account)
  }

  return {
    async ensureScanned(account) {
      if (!scanned.has(account.wallet)) await sync(account)
    },

    isScanned: account => scanned.has(account.wallet),

    async purgeAccount(accountGroupId) {
      const ofGroup = loaded.get(accountGroupId)

      loaded.delete(accountGroupId)
      await Promise.all([...(ofGroup?.values() ?? [])].map(forget))
      await store.removeAccount(accountGroupId)
    },

    resolve,

    save,

    serially: (account, task) =>
      perWallet.run(JSON.stringify([account.accountGroupId, account.chain.id]), task),

    sync,

    async withSigner(account, sign) {
      const signer = signerOf(keyManager.getUnlockedState(), account)

      try {
        return await sign(signer)
      } finally {
        signer.uniffiDestroy()
      }
    },
  }
}

type SignerInput = { accountIndex: number; keySourceId?: KeySourceId; network: BitcoinNetwork }
