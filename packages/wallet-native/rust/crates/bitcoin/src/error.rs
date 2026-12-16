use std::sync::PoisonError;

use bdk_esplora::esplora_client;
use bdk_wallet::error::{BuildFeeBumpError, CreateTxError};

use super::BitcoinNetwork;
use super::network::fee_rate_sat_per_kvb;

/// Errors returned by the Bitcoin part of the library.
///
/// No message carries key material or the mnemonic: errors built from foreign
/// errors either drop their text (mnemonic, signing) or come from public data
/// (addresses, descriptors, transactions, server answers).
#[derive(uniffi::Error, thiserror::Error, Debug)]
pub enum BitcoinError {
    /// The text is not a Bitcoin address.
    #[error("Invalid address: {msg}")]
    InvalidAddress {
        /// Why it does not parse.
        msg: String,
    },

    /// The address is valid, but for another network.
    #[error("The address {address} is not a {expected:?} address")]
    WrongNetwork {
        /// The address as given.
        address: String,
        /// The network it was checked against.
        expected: BitcoinNetwork,
    },

    /// The wallet cannot pay the recipients and the fee.
    #[error("Insufficient funds: {needed} sats needed, {available} sats available")]
    InsufficientFunds {
        /// Sats the transaction needs (amounts and fee).
        needed: u64,
        /// Sats the wallet can spend.
        available: u64,
    },

    /// A recipient amount is below the dust limit of its output script.
    #[error("The amount of recipient {index} is below the dust limit")]
    Dust {
        /// The index of the recipient in the request.
        index: u32,
    },

    /// A fee bump must pay a higher rate than the transaction it replaces.
    #[error("The fee rate must be at least {required_sat_per_kvb} sat/kvB")]
    FeeRateTooLow {
        /// The lowest accepted rate.
        required_sat_per_kvb: u64,
    },

    /// A fee rate of 0 (below 4 sat/kvB) or above 1,000,000 sat/kvB.
    #[error("Invalid fee rate: {sat_per_kvb} sat/kvB")]
    InvalidFeeRate {
        /// The rejected rate.
        sat_per_kvb: u64,
    },

    /// The phrase is not a valid BIP-39 English mnemonic.
    #[error("Invalid mnemonic: {reason}")]
    InvalidMnemonic {
        /// What is wrong with it (never the words themselves).
        reason: String,
    },

    /// An argument out of its range (account or derivation index not below
    /// 2^31, a stop gap of 0, an input index outside the PSBT, ...).
    #[error("Invalid argument: {msg}")]
    InvalidArgument {
        /// Which argument and why.
        msg: String,
    },

    /// A descriptor that does not parse, holds private keys, or does not match
    /// the network.
    #[error("Invalid descriptor: {msg}")]
    InvalidDescriptor {
        /// Why it was rejected.
        msg: String,
    },

    /// A PSBT that does not parse or lacks the data an operation needs.
    #[error("Invalid PSBT: {msg}")]
    InvalidPsbt {
        /// What is wrong with it.
        msg: String,
    },

    /// A transaction or txid that does not parse.
    #[error("Invalid transaction: {msg}")]
    InvalidTransaction {
        /// What is wrong with it.
        msg: String,
    },

    /// The signer refused or failed to sign.
    #[error("Signing failed: {msg}")]
    Signing {
        /// Why (never key material).
        msg: String,
    },

    /// A wallet operation failed: a fee bump of a confirmed or unknown
    /// transaction, an update that does not connect to the wallet's chain, ...
    #[error("Wallet error: {msg}")]
    Wallet {
        /// BDK's description.
        msg: String,
    },

    /// The Esplora request failed before an HTTP answer (connection, TLS,
    /// timeout) or the answer did not parse.
    #[error("Esplora error: {msg}")]
    Esplora {
        /// The client's description.
        msg: String,
    },

    /// The Esplora server answered with an HTTP error.
    #[error("Esplora returned HTTP {status}: {body}")]
    EsploraHttp {
        /// The HTTP status code.
        status: u16,
        /// The response body (for a broadcast, the node's reject reason).
        body: String,
    },

    /// A persisted changeset that does not parse or belongs to other
    /// descriptors or another network.
    #[error("Persistence error: {msg}")]
    Persistence {
        /// Why it was rejected.
        msg: String,
    },
}

impl BitcoinError {
    pub(crate) fn invalid_argument(msg: impl Into<String>) -> Self {
        Self::InvalidArgument { msg: msg.into() }
    }

    pub(crate) fn invalid_psbt(msg: impl Into<String>) -> Self {
        Self::InvalidPsbt { msg: msg.into() }
    }

    pub(crate) fn signing(msg: impl Into<String>) -> Self {
        Self::Signing { msg: msg.into() }
    }

    pub(crate) fn wallet(msg: impl ToString) -> Self {
        Self::Wallet {
            msg: msg.to_string(),
        }
    }

    pub(crate) fn persistence(msg: impl ToString) -> Self {
        Self::Persistence {
            msg: msg.to_string(),
        }
    }

    pub(crate) fn invalid_transaction(msg: impl ToString) -> Self {
        Self::InvalidTransaction {
            msg: msg.to_string(),
        }
    }
}

impl From<CreateTxError> for BitcoinError {
    fn from(error: CreateTxError) -> Self {
        match error {
            CreateTxError::CoinSelection(missing) => BitcoinError::InsufficientFunds {
                needed: missing.needed.to_sat(),
                available: missing.available.to_sat(),
            },
            CreateTxError::OutputBelowDustLimit(index) => BitcoinError::Dust {
                index: u32::try_from(index).unwrap_or(u32::MAX),
            },
            CreateTxError::FeeRateTooLow { required } => BitcoinError::FeeRateTooLow {
                required_sat_per_kvb: fee_rate_sat_per_kvb(required),
            },
            other => BitcoinError::wallet(other),
        }
    }
}

impl From<BuildFeeBumpError> for BitcoinError {
    fn from(error: BuildFeeBumpError) -> Self {
        BitcoinError::wallet(error)
    }
}

impl From<esplora_client::Error> for BitcoinError {
    fn from(error: esplora_client::Error) -> Self {
        match error {
            esplora_client::Error::HttpResponse { status, message } => BitcoinError::EsploraHttp {
                status,
                body: message,
            },
            other => BitcoinError::Esplora {
                msg: other.to_string(),
            },
        }
    }
}

impl From<Box<esplora_client::Error>> for BitcoinError {
    fn from(error: Box<esplora_client::Error>) -> Self {
        (*error).into()
    }
}

impl<T> From<PoisonError<T>> for BitcoinError {
    fn from(_: PoisonError<T>) -> Self {
        BitcoinError::wallet("the wallet lock is poisoned by an earlier panic")
    }
}
