//! The LWK (Liquid Wallet Kit) surface: everything the extension used from
//! `lwk_wasm`, exported through UniFFI.
//!
//! Network I/O and CPU-heavy work (scans, broadcast, signing, blinding,
//! transaction building, finalization) are `async` exports that run on the
//! shared `wallet_native_runtime`; getters and parsers are synchronous.

uniffi::setup_scaffolding!("liquid");

mod asset;
mod blockdata;
mod client;
mod error;
mod network;
mod pset;
mod signer;
mod tx_builder;
mod wollet;

// Types the submodules share. Every exported item is registered with UniFFI
// where it is defined, so these imports are only for sibling modules.
use asset::{AssetBlindingFactor, AssetId, ValueBlindingFactor};
use blockdata::{
    Address, BlockHeader, ExternalUtxo, OutPoint, Script, Transaction, TxOutSecrets, Txid,
    WalletTx, WalletTxOut,
};
use error::LwkError;
use network::Network;
use pset::{Pset, PsetDetails};
use signer::DerivationPath;
use wollet::{Update, Wollet, WolletDescriptor};
