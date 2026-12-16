//! The Bitcoin wallet surface: BIP-84 accounts derived from the wallet phrase,
//! a watch-only BDK wallet persisted as a JSON changeset, PSBTs, message
//! signing (BIP-137 and BIP-322) and an async Esplora client, exported through
//! UniFFI.
//!
//! Every exported name starts with `Bitcoin` (or `bitcoin_` for functions):
//! the crates linked into `wallet_native` share one TypeScript and Swift
//! namespace, and LWK already exports `Network`, `Address`, `Signer`, ...
//!
//! Keys never enter the wallet: `BitcoinSigner` holds the account key and signs
//! PSBTs itself (BDK 4 removes wallet-owned signers). Network I/O and signing
//! are `async` exports that run on the shared `wallet_native_runtime`; reads
//! of the wallet state are synchronous.

uniffi::setup_scaffolding!("bitcoin");

mod client;
mod error;
mod network;
mod psbt;
mod signer;
mod wallet;

use std::sync::LazyLock;

use bdk_wallet::bitcoin::secp256k1::{All, Secp256k1};

// Types the submodules share. Every exported item is registered with UniFFI
// where it is defined, so these imports are only for sibling modules.
use error::BitcoinError;
use network::{BitcoinKeychain, BitcoinNetwork};
use psbt::BitcoinPsbt;
use wallet::BitcoinWallet;

/// The one secp256k1 context for signing, verification and key derivation.
static SECP: LazyLock<Secp256k1<All>> = LazyLock::new(Secp256k1::new);
