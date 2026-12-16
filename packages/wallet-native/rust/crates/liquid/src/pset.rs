// Adapted from LWK's lwk_bindings (MIT OR BSD-2-Clause).

use std::collections::HashMap;
use std::fmt::{self, Display};
use std::sync::{Arc, Mutex};

use elements::pset::PartiallySignedTransaction;
use lwk_wollet::secp256k1::rand::thread_rng;

use super::{Address, AssetId, LwkError, Script, Transaction, TxOutSecrets, Txid};
use wallet_native_runtime as runtime;

/// A Partially Signed Elements Transaction, displayed as base64.
#[derive(uniffi::Object, PartialEq, Debug, Clone)]
#[uniffi::export(Display)]
pub struct Pset {
    pub(crate) inner: PartiallySignedTransaction,
}

impl Display for Pset {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

impl From<PartiallySignedTransaction> for Pset {
    fn from(inner: PartiallySignedTransaction) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl Pset {
    /// Parses a base64 PSET.
    #[uniffi::constructor]
    pub fn new(base64: &str) -> Result<Arc<Self>, LwkError> {
        let inner: PartiallySignedTransaction = base64.trim().parse()?;
        Ok(Arc::new(inner.into()))
    }

    /// Copies of the inputs.
    pub fn inputs(&self) -> Vec<Arc<PsetInput>> {
        self.inner
            .inputs()
            .iter()
            .map(|input| Arc::new(PsetInput { inner: input.clone() }))
            .collect()
    }

    /// Copies of the outputs.
    pub fn outputs(&self) -> Vec<Arc<PsetOutput>> {
        self.inner
            .outputs()
            .iter()
            .map(|output| Arc::new(PsetOutput { inner: output.clone() }))
            .collect()
    }

    /// Extracts the transaction, with the signatures and witnesses the PSET has.
    pub async fn extract_tx(&self) -> Result<Arc<Transaction>, LwkError> {
        let pset = self.inner.clone();
        runtime::blocking(move || Ok(Arc::new(pset.extract_tx()?.into()))).await
    }
}

/// A PSET input (read-only).
#[derive(uniffi::Object, Debug)]
pub struct PsetInput {
    inner: elements::pset::Input,
}

#[uniffi::export]
impl PsetInput {
    /// The txid of the spent output.
    pub fn previous_txid(&self) -> Arc<Txid> {
        Arc::new(self.inner.previous_txid.into())
    }

    /// The index of the spent output.
    pub fn previous_vout(&self) -> u32 {
        self.inner.previous_output_index
    }

    /// The script pubkey of the spent output, when the witness UTXO is present.
    pub fn previous_script_pubkey(&self) -> Option<Arc<Script>> {
        self.inner
            .witness_utxo
            .as_ref()
            .map(|utxo| Arc::new(utxo.script_pubkey.clone().into()))
    }

    /// The sighash declared by the input, else the default implied by the spent
    /// script, or `None` when the spent output is unknown.
    pub fn sighash(&self) -> Option<u32> {
        lwk_common::input_sighash(&self.inner)
    }

    /// The (re)issuance of this input, if any.
    pub fn issuance(&self) -> Option<Arc<Issuance>> {
        self.inner.has_issuance().then(|| {
            Arc::new(Issuance {
                inner: lwk_common::Issuance::new(&self.inner),
            })
        })
    }
}

/// A PSET output (read-only).
#[derive(uniffi::Object, Debug)]
pub struct PsetOutput {
    inner: elements::pset::Output,
}

#[uniffi::export]
impl PsetOutput {
    /// The script pubkey (empty for the fee output).
    pub fn script_pubkey(&self) -> Arc<Script> {
        Arc::new(self.inner.script_pubkey.clone().into())
    }

    /// The explicit amount in satoshi, if set.
    pub fn amount(&self) -> Option<u64> {
        self.inner.amount
    }

    /// The explicit asset, if set.
    pub fn asset(&self) -> Option<AssetId> {
        self.inner.asset.map(Into::into)
    }

    /// The index of the input whose owner blinds this output, if set.
    pub fn blinder_index(&self) -> Option<u32> {
        self.inner.blinder_index
    }
}

/// Builds a PSET v2 from inputs and outputs and blinds it.
///
/// Like lwk_wasm, every method consumes the builder and returns the next one;
/// using a consumed builder fails with `LwkError.ObjectConsumed`.
#[derive(uniffi::Object, Debug)]
pub struct PsetBuilder {
    inner: Mutex<Option<PartiallySignedTransaction>>,
}

impl PsetBuilder {
    fn wrap(pset: PartiallySignedTransaction) -> Arc<Self> {
        Arc::new(Self {
            inner: Mutex::new(Some(pset)),
        })
    }

    fn take(&self) -> Result<PartiallySignedTransaction, LwkError> {
        self.inner.lock()?.take().ok_or(LwkError::ObjectConsumed)
    }
}

#[uniffi::export]
impl PsetBuilder {
    /// Starts an empty PSET v2.
    #[uniffi::constructor]
    pub fn new_v2() -> Arc<Self> {
        Self::wrap(PartiallySignedTransaction::new_v2())
    }

    /// Appends a copy of `input`.
    pub fn add_input(&self, input: &PsetInput) -> Result<Arc<Self>, LwkError> {
        let mut pset = self.take()?;
        pset.add_input(input.inner.clone());
        Ok(Self::wrap(pset))
    }

    /// Appends a copy of `output`.
    pub fn add_output(&self, output: &PsetOutput) -> Result<Arc<Self>, LwkError> {
        let mut pset = self.take()?;
        pset.add_output(output.inner.clone());
        Ok(Self::wrap(pset))
    }

    /// Blinds the outputs that have a blinding key, balancing the last one.
    ///
    /// `secrets[i]` are the secrets of the input at `input_indices[i]`; the two
    /// lists must have the same length and the indices must be unique.
    pub async fn blind_last(
        &self,
        input_indices: Vec<u32>,
        secrets: Vec<Arc<TxOutSecrets>>,
    ) -> Result<Arc<Self>, LwkError> {
        if input_indices.len() != secrets.len() {
            return Err(LwkError::generic(format!(
                "input_indices length ({}) must match secrets length ({})",
                input_indices.len(),
                secrets.len()
            )));
        }
        let mut by_input = HashMap::with_capacity(input_indices.len());
        for (index, secret) in input_indices.into_iter().zip(&secrets) {
            if by_input.insert(index as usize, secret.inner).is_some() {
                return Err(LwkError::generic(format!(
                    "input_indices must be unique, duplicate index {index}"
                )));
            }
        }
        let mut pset = self.take()?;
        runtime::blocking(move || {
            pset.blind_last(&mut thread_rng(), &lwk_wollet::EC, &by_input)?;
            Ok(Self::wrap(pset))
        })
        .await
    }

    /// Finishes the PSET.
    pub fn build(&self) -> Result<Arc<Pset>, LwkError> {
        Ok(Arc::new(self.take()?.into()))
    }
}

/// A PSET's effect on a wallet, from `Wollet::pset_details`.
#[derive(uniffi::Object, Debug)]
pub struct PsetDetails {
    inner: lwk_common::PsetDetails,
}

impl From<lwk_common::PsetDetails> for PsetDetails {
    fn from(inner: lwk_common::PsetDetails) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl PsetDetails {
    /// The net balance, fees and recipients.
    pub fn balance(&self) -> Arc<PsetBalance> {
        Arc::new(PsetBalance {
            inner: self.inner.balance().clone(),
        })
    }

    /// One entry per input that may carry an issuance or reissuance.
    pub fn inputs_issuances(&self) -> Vec<Arc<Issuance>> {
        self.inner
            .issuances()
            .iter()
            .map(|issuance| Arc::new(Issuance { inner: issuance.clone() }))
            .collect()
    }
}

/// The wallet-side balance of a PSET.
#[derive(uniffi::Object, Debug)]
pub struct PsetBalance {
    inner: lwk_common::PsetBalance,
}

#[uniffi::export]
impl PsetBalance {
    /// The fees per asset.
    pub fn fees(&self) -> HashMap<AssetId, u64> {
        self.inner
            .fees()
            .iter()
            .map(|(asset, value)| ((*asset).into(), *value))
            .collect()
    }

    /// The net effect per asset on the wallet (negative when spent).
    pub fn balances(&self) -> HashMap<AssetId, i64> {
        self.inner
            .balances()
            .iter()
            .map(|(asset, value)| ((*asset).into(), *value))
            .collect()
    }

    /// The outputs paying outside the wallet.
    pub fn recipients(&self) -> Vec<Arc<Recipient>> {
        self.inner
            .recipients()
            .iter()
            .map(|recipient| Arc::new(Recipient { inner: recipient.clone() }))
            .collect()
    }
}

/// An output of a PSET paying outside the wallet.
#[derive(uniffi::Object, Debug)]
pub struct Recipient {
    inner: lwk_common::Recipient,
}

#[uniffi::export]
impl Recipient {
    /// The address, when the script has one.
    pub fn address(&self) -> Option<Arc<Address>> {
        self.inner
            .address()
            .map(|address| Arc::new(address.clone().into()))
    }

    /// The output index.
    pub fn vout(&self) -> u32 {
        self.inner.vout()
    }

    /// The asset, when known.
    pub fn asset(&self) -> Option<AssetId> {
        self.inner.asset().map(Into::into)
    }

    /// The value in satoshi, when known.
    pub fn value(&self) -> Option<u64> {
        self.inner.value()
    }
}

/// The issuance or reissuance of a PSET input.
#[derive(uniffi::Object, Debug)]
pub struct Issuance {
    inner: lwk_common::Issuance,
}

#[uniffi::export]
impl Issuance {
    /// The issued asset, or `None` for a null issuance.
    pub fn asset(&self) -> Option<AssetId> {
        self.inner.asset().map(Into::into)
    }

    /// The reissuance token, or `None` for a null issuance.
    pub fn token(&self) -> Option<AssetId> {
        self.inner.token().map(Into::into)
    }

    /// Whether this is a new issuance.
    pub fn is_issuance(&self) -> bool {
        self.inner.is_issuance()
    }

    /// Whether this is a reissuance.
    pub fn is_reissuance(&self) -> bool {
        self.inner.is_reissuance()
    }

    /// Whether the input carries no issuance.
    pub fn is_null(&self) -> bool {
        self.inner.is_null()
    }

    /// The issued amount in satoshi, when explicit.
    pub fn asset_satoshi(&self) -> Option<u64> {
        self.inner.asset_satoshi()
    }

    /// The issued token amount in satoshi, when explicit.
    pub fn token_satoshi(&self) -> Option<u64> {
        self.inner.token_satoshi()
    }
}

#[cfg(test)]
mod tests {
    use elements::bitcoin::hashes::{Hash, HashEngine, Hmac, HmacEngine, sha256};

    use super::super::signer::tests::{block_on, ABANDON};
    use super::super::blockdata::SecretKey;
    use super::super::signer::{Mnemonic, SignOptions, Signer};
    use super::super::Network;
    use super::*;

    const PSET: &str =
        include_str!("../../../../vendor/lwk/lwk_jade/test_data/pset_to_be_signed.base64");
    const TX: &str =
        include_str!("../../../../vendor/lwk/lwk_jade/test_data/pset_to_be_signed_transaction.hex");

    #[test]
    fn pset_roundtrip() {
        let pset = Pset::new(PSET).unwrap();
        assert_eq!(pset.to_string(), PSET.trim());
        assert_eq!(Pset::new(&pset.to_string()).unwrap(), pset);

        let tx = block_on(pset.extract_tx()).unwrap();
        assert_eq!(tx.to_string(), TX.trim());
        assert_eq!(pset.inputs().len(), tx.inner.input.len());
        assert_eq!(pset.outputs().len(), tx.outputs().len());

        let input = &pset.inputs()[0];
        assert_eq!(input.previous_txid().to_string(), tx.inner.input[0].previous_output.txid.to_string());
        assert!(input.previous_script_pubkey().is_some());
        assert!(input.issuance().is_none());
        assert_eq!(input.sighash(), Some(1));
        let fee = pset
            .outputs()
            .into_iter()
            .find(|output| output.script_pubkey().bytes().is_empty())
            .unwrap();
        assert!(fee.amount().unwrap() > 0);

        assert!(Pset::new("not a pset").is_err());
    }

    #[test]
    fn regtest_signer_signs_the_test_pset() {
        let signer =
            Signer::new(&Mnemonic::new(ABANDON).unwrap(), &Network::regtest_default()).unwrap();
        let pset = Pset::new(PSET).unwrap();
        let signed = block_on(signer.sign(&pset)).unwrap();
        assert_ne!(*signed, *pset);
        let again = block_on(signer.sign_with_options(
            &pset,
            &SignOptions::dangerous_allow_any_sighash(),
        ))
        .unwrap();
        assert_eq!(*again, *signed);
    }

    #[test]
    fn builder_rebuilds_and_blinds() {
        let pset = Pset::new(PSET).unwrap();
        let mut builder = PsetBuilder::new_v2();
        for input in pset.inputs() {
            builder = builder.add_input(&input).unwrap();
        }
        for output in pset.outputs() {
            builder = builder.add_output(&output).unwrap();
        }
        let rebuilt = builder.build().unwrap();
        assert_eq!(rebuilt.inputs().len(), pset.inputs().len());
        assert_eq!(rebuilt.outputs().len(), pset.outputs().len());
        assert!(matches!(builder.build(), Err(LwkError::ObjectConsumed)));

        let mismatched = PsetBuilder::new_v2();
        assert!(block_on(mismatched.blind_last(vec![0, 1], vec![])).is_err());
        let duplicate = TxOutSecrets::from_explicit(Network::testnet().policy_asset(), 1);
        assert!(
            block_on(mismatched.blind_last(vec![0, 0], vec![duplicate.clone(), duplicate]))
                .is_err()
        );
        // Neither validation failure consumed the builder.
        assert!(mismatched.build().is_ok());
    }

    /// Blinds a payment to the abandon wallet's first address from an explicit
    /// input, then unblinds the result with the address's SLIP77 key.
    #[test]
    fn blind_last_then_unblind() {
        let asset = *Network::testnet().policy_asset().as_ref();
        let address: elements::Address = "tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z58hd7zrsg9qn".parse().unwrap();
        let spk = address.script_pubkey();

        let mut input = elements::pset::Input::from_prevout(
            "0000000000000000000000000000000000000000000000000000000000000001:0"
                .parse()
                .unwrap(),
        );
        input.witness_utxo = Some(elements::TxOut {
            asset: elements::confidential::Asset::Explicit(asset),
            value: elements::confidential::Value::Explicit(10_000),
            nonce: elements::confidential::Nonce::Null,
            script_pubkey: spk.clone(),
            witness: Default::default(),
        });
        let payment = elements::pset::Output {
            script_pubkey: spk.clone(),
            amount: Some(9_000),
            asset: Some(asset),
            blinding_key: address.blinding_pubkey.map(elements::bitcoin::PublicKey::new),
            blinder_index: Some(0),
            ..Default::default()
        };
        let fee = elements::pset::Output::new_explicit(
            elements::Script::new(),
            1_000,
            asset,
            None,
        );

        let builder = PsetBuilder::new_v2()
            .add_input(&PsetInput { inner: input })
            .unwrap()
            .add_output(&PsetOutput { inner: payment })
            .unwrap()
            .add_output(&PsetOutput { inner: fee })
            .unwrap();
        let secrets = TxOutSecrets::from_explicit(asset.into(), 10_000);
        let blinded = block_on(builder.blind_last(vec![0], vec![secrets]))
            .unwrap()
            .build()
            .unwrap();
        let tx = block_on(blinded.extract_tx()).unwrap();
        let outputs = tx.outputs();
        assert!(outputs[0].is_partially_blinded());
        assert!(!outputs[1].is_partially_blinded());

        let master =
            elements::hex::decode_to_vec("9c8e4f05c7711a98c838be228bcb84924d4570ca53f35fa1c793e58841d47023")
                .unwrap();
        let mut engine = HmacEngine::<sha256::Hash>::new(&master);
        engine.input(spk.as_bytes());
        let key = Hmac::<sha256::Hash>::from_engine(engine).to_byte_array();
        let unblinded = outputs[0]
            .unblind(&SecretKey::from_bytes(&key).unwrap())
            .unwrap();
        assert_eq!(unblinded.value(), 9_000);
        assert_eq!(*unblinded.asset().as_ref(), asset);
        assert!(!unblinded.is_explicit());
    }
}
