// Adapted from LWK's lwk_bindings (MIT OR BSD-2-Clause).

use std::fmt::Debug;
use std::sync::PoisonError;

use super::asset::AssetId;

/// Errors returned by the LWK part of the library.
#[derive(uniffi::Error, thiserror::Error, Debug)]
pub enum LwkError {
    /// A failure callers do not branch on, with LWK's or rust-elements' debug
    /// description. The text is diagnostic: an outcome the app reacts to gets a
    /// variant of its own instead of being matched in this text.
    #[error("{msg}")]
    Generic {
        /// What went wrong.
        msg: String,
    },

    /// A consuming builder (`TxBuilder`, `PsetBuilder`) was used again after a
    /// method consumed it.
    #[error("The object was already consumed by a previous call")]
    ObjectConsumed,

    /// A `Wollet` cannot be changed while a scan, transaction build, finalization
    /// or PSET inspection on it is still running; await that call first.
    #[error("The wollet is in use by a pending operation")]
    WolletBusy,

    /// The wallet cannot pay the recipients and the fee.
    #[error("Insufficient funds: missing {missing_sats} units of asset {asset_id}")]
    InsufficientFunds {
        /// How much of `asset_id` is missing, in its base units.
        missing_sats: u64,
        /// The asset that is short.
        asset_id: AssetId,
    },

    /// An Esplora or Waterfalls server answered with an HTTP error.
    #[error("{url} returned HTTP {status}{}", .body.as_deref().map(|b| format!(": {b}")).unwrap_or_default())]
    EsploraHttp {
        /// The requested URL.
        url: String,
        /// The HTTP status code.
        status: u16,
        /// The response body, when there was one.
        body: Option<String>,
    },
}

impl LwkError {
    pub(crate) fn generic(msg: impl Into<String>) -> Self {
        Self::Generic { msg: msg.into() }
    }

    /// Wraps any foreign error with its debug description, as lwk_bindings does.
    pub(crate) fn debug(error: impl Debug) -> Self {
        Self::Generic {
            msg: format!("{error:?}"),
        }
    }
}

impl From<lwk_wollet::Error> for LwkError {
    fn from(value: lwk_wollet::Error) -> Self {
        match value {
            lwk_wollet::Error::EsploraHttpError { url, status, body } => {
                LwkError::EsploraHttp { url, status, body }
            }
            lwk_wollet::Error::InsufficientFunds {
                missing_sats,
                asset_id,
            } => LwkError::InsufficientFunds {
                missing_sats,
                asset_id: asset_id.into(),
            },
            other => LwkError::debug(other),
        }
    }
}

impl<T> From<PoisonError<T>> for LwkError {
    fn from(error: PoisonError<T>) -> Self {
        LwkError::generic(format!("Poisoned lock: {error}"))
    }
}

/// Implements `From<E> for LwkError` through the debug description.
macro_rules! debug_errors {
    ($($error:ty),* $(,)?) => {
        $(impl From<$error> for LwkError {
            fn from(value: $error) -> Self {
                LwkError::debug(value)
            }
        })*
    };
}

debug_errors!(
    elements::pset::ParseError,
    elements::pset::Error,
    elements::pset::PsetBlindError,
    elements::encode::Error,
    elements::bitcoin::transaction::ParseOutPointError,
    elements::AddressError,
    elements::UnblindError,
    elements::secp256k1_zkp::Error,
    elements::bitcoin::bip32::Error,
    elements_miniscript::psbt::Error,
    lwk_signer::bip39::Error,
    lwk_signer::NewError,
    lwk_signer::SignError,
    lwk_common::Error,
    lwk_common::InvalidKeyOriginXpub,
    lwk_common::AddressParseError,
    std::array::TryFromSliceError,
);
