// Adapted from Simplex's smplx-wasm crate (MIT).
use simplicityhl::elements::{self, Transaction};

/// A finished transaction and the fee it pays.
#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct SmplxSignedTransaction {
    /// The fee it pays, in satoshis.
    pub fee_sats: u64,
    /// The consensus-encoded transaction, ready to broadcast.
    pub hex: String,
    /// The transaction id it will have once broadcast.
    pub txid: String,
}

impl SmplxSignedTransaction {
    pub(crate) fn new(transaction: &Transaction, fee_sats: u64) -> Self {
        Self {
            fee_sats,
            hex: elements::encode::serialize_hex(transaction),
            txid: transaction.txid().to_string(),
        }
    }
}
