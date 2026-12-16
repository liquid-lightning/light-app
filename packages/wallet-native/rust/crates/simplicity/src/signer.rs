// Adapted from Simplex's smplx-wasm crate (MIT).
use std::sync::Arc;

use smplx_sdk::signer::Signer as SdkSigner;

use super::SmplxError;
use super::network::network_from_str;
use super::signed_transaction::SmplxSignedTransaction;
use super::transaction_builder::SmplxTransactionBuilder;
use wallet_native_runtime as runtime;

/// The wallet's signer that understands how to work with Simplicity.
#[derive(uniffi::Object)]
pub struct SmplxSigner {
    signer: Arc<SdkSigner>,
}

#[uniffi::export]
impl SmplxSigner {
    /// Creates a signer from an account mnemonic, for `network` (`liquid`, `liquidtestnet` or
    /// `regtest`).
    ///
    /// # Errors
    /// Returns an error if the mnemonic is not a valid BIP-39 mnemonic or the network name is
    /// unknown.
    #[uniffi::constructor]
    pub fn new(mnemonic: String, network: String) -> Result<Self, SmplxError> {
        let network = network_from_str(&network)?;

        // The SDK panics on a mnemonic it cannot parse, so it is parsed here first, the same way.
        mnemonic
            .parse::<bip39::Mnemonic>()
            .map_err(|e| SmplxError::new(format!("Invalid mnemonic: {e}")))?;

        Ok(Self {
            signer: Arc::new(SdkSigner::from_mnemonic(&mnemonic, network)),
        })
    }

    /// The WPKH address of the signer's own key.
    #[must_use]
    pub fn address(&self) -> String {
        self.signer.get_address().to_string()
    }

    /// The confidential WPKH address of the signer's own key.
    #[must_use]
    pub fn confidential_address(&self) -> String {
        self.signer.get_confidential_address().to_string()
    }

    /// The x-only public key used for Schnorr and taproot, as lowercase hex.
    #[must_use]
    pub fn schnorr_public_key(&self) -> String {
        hex::encode(self.signer.get_schnorr_public_key().serialize())
    }

    /// The compressed public key used for native inputs, as lowercase hex.
    #[must_use]
    pub fn ecdsa_public_key(&self) -> String {
        hex::encode(self.signer.get_ecdsa_public_key().to_bytes())
    }

    /// The scriptPubKey of the signer's own address, as lowercase hex.
    #[must_use]
    pub fn script_pubkey_hex(&self) -> String {
        hex::encode(self.signer.get_address().script_pubkey().as_bytes())
    }

    /// The blinding public key, as lowercase hex.
    #[must_use]
    pub fn blinding_public_key(&self) -> String {
        hex::encode(self.signer.get_blinding_public_key().to_bytes())
    }

    /// The fee `finalize_strict` would pay for an assembled transaction at `fee_rate` sats/kvb, in
    /// satoshis.
    ///
    /// # Errors
    /// Returns an error if the transaction cannot be completed or a program rejects the spend.
    pub async fn estimate_strict(
        &self,
        builder: Arc<SmplxTransactionBuilder>,
        fee_rate: f32,
    ) -> Result<u64, SmplxError> {
        let signer = Arc::clone(&self.signer);
        let transaction = builder.snapshot();

        runtime::blocking(move || {
            signer
                .estimate_strict(&transaction, fee_rate)
                .map_err(|e| SmplxError::new(format!("Could not estimate the transaction fee: {e}")))
        })
        .await
    }

    /// Blinds, signs and finalizes an assembled transaction, adding a change output and a fee
    /// output at `fee_rate` sats/kvb.
    ///
    /// # Errors
    /// Returns an error if the transaction cannot be balanced, blinded, signed or finalized.
    pub async fn finalize_strict(
        &self,
        builder: Arc<SmplxTransactionBuilder>,
        fee_rate: f32,
    ) -> Result<SmplxSignedTransaction, SmplxError> {
        let signer = Arc::clone(&self.signer);
        let transaction = builder.snapshot();

        runtime::blocking(move || {
            let (transaction, fee_sats) = signer
                .finalize_strict(&transaction, fee_rate)
                .map_err(|e| SmplxError::new(format!("Could not finalize the transaction: {e}")))?;

            Ok(SmplxSignedTransaction::new(&transaction, fee_sats))
        })
        .await
    }

    /// Blinds, signs and finalizes an assembled transaction with no change output, paying its
    /// whole policy-asset surplus as the fee.
    ///
    /// The surplus must cover the fee `smplx_estimate_strict_fee` returns at the same `fee_rate`.
    /// The fee paid is the inputs minus the outputs, so it is known before signing.
    ///
    /// # Errors
    /// Returns an error if the surplus is below that fee, or if the transaction cannot be
    /// balanced, blinded, signed or finalized.
    pub async fn finalize_strict_fee(
        &self,
        builder: Arc<SmplxTransactionBuilder>,
        fee_rate: f32,
    ) -> Result<SmplxSignedTransaction, SmplxError> {
        let signer = Arc::clone(&self.signer);
        let transaction = builder.snapshot();

        runtime::blocking(move || {
            let (transaction, fee_sats) = signer
                .finalize_strict_fee(&transaction, fee_rate)
                .map_err(|e| SmplxError::new(format!("Could not finalize the transaction: {e}")))?;

            Ok(SmplxSignedTransaction::new(&transaction, fee_sats))
        })
        .await
    }
}

/// The fee `SmplxSigner.finalize_strict_fee` needs an assembled transaction to pay on `network`
/// at `fee_rate` sats/kvb. Needs no key, so it can price a spend before the wallet is unlocked.
///
/// Every program input runs with its signature checks passing, and every signature is
/// measured at the largest size the signer makes. Returns the fee even if the transaction's
/// surplus can't cover the fee.
///
/// Replaces the wasm API's static `Signer.estimateStrictFee(builder, network, feeRate)`.
///
/// # Errors
/// Returns an error if the network name is unknown, an input's amount is unknown, an input is
/// spent twice, a confidential input has no blinded output, or a program rejects the spend.
#[uniffi::export]
pub async fn smplx_estimate_strict_fee(
    builder: Arc<SmplxTransactionBuilder>,
    network: String,
    fee_rate: f32,
) -> Result<u64, SmplxError> {
    let network = network_from_str(&network)?;
    let transaction = builder.snapshot();

    runtime::blocking(move || {
        SdkSigner::estimate_strict_fee(&transaction, &network, fee_rate)
            .map_err(|e| SmplxError::new(format!("Could not estimate the transaction fee: {e}")))
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::SmplxSigner;

    const MNEMONIC: &str = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

    #[test]
    fn invalid_mnemonic_is_an_error_not_a_panic() {
        let refused = SmplxSigner::new("not a mnemonic".to_string(), "liquid".to_string())
            .err()
            .expect("an invalid mnemonic");

        assert!(refused.to_string().starts_with("Invalid mnemonic"), "{refused}");
    }

    #[test]
    fn unknown_network_is_rejected() {
        assert!(SmplxSigner::new(MNEMONIC.to_string(), "bitcoin".to_string()).is_err());
    }

    #[test]
    fn keys_are_hex_of_their_encoded_width() {
        let signer = SmplxSigner::new(MNEMONIC.to_string(), "liquidtestnet".to_string()).expect("a signer");

        assert_eq!(signer.blinding_public_key().len(), 66);
        assert_eq!(signer.ecdsa_public_key().len(), 66);
        assert_eq!(signer.schnorr_public_key().len(), 64);
    }
}
