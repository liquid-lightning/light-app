// Adapted from LWK's lwk_bindings (MIT OR BSD-2-Clause).

use std::fmt::{self, Display};
use std::str::FromStr;
use std::sync::Arc;

use elements::bitcoin::bip32;
use elements_miniscript::descriptor::checksum::desc_checksum;
use lwk_signer::bip39;

use super::{LwkError, Network, Pset, WolletDescriptor};
use wallet_native_runtime as runtime;

/// A BIP39 mnemonic.
#[derive(uniffi::Object, PartialEq, Eq, Debug)]
#[uniffi::export(Display)]
pub struct Mnemonic {
    inner: bip39::Mnemonic,
}

impl Display for Mnemonic {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

#[uniffi::export]
impl Mnemonic {
    /// Parses a mnemonic from its words.
    #[uniffi::constructor]
    pub fn new(s: &str) -> Result<Arc<Self>, LwkError> {
        let inner = bip39::Mnemonic::from_str(s)?;
        Ok(Arc::new(Self { inner }))
    }

    /// Creates the mnemonic encoding `entropy` (16, 20, 24, 28 or 32 bytes).
    #[uniffi::constructor]
    pub fn from_entropy(entropy: &[u8]) -> Result<Arc<Self>, LwkError> {
        let inner = bip39::Mnemonic::from_entropy(entropy)?;
        Ok(Arc::new(Self { inner }))
    }
}

/// A BIP32 derivation path, like `m/84'/1'/0'/0/0`.
#[derive(uniffi::Object, PartialEq, Eq, Debug, Clone)]
#[uniffi::export(Display)]
pub struct DerivationPath {
    pub(crate) inner: bip32::DerivationPath,
}

impl Display for DerivationPath {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

impl From<bip32::DerivationPath> for DerivationPath {
    fn from(inner: bip32::DerivationPath) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl DerivationPath {
    /// Parses a derivation path, for example `"m/84'/1'/0'"` or `"84h/1h/0h"`.
    #[uniffi::constructor]
    pub fn new(path: &str) -> Result<Arc<Self>, LwkError> {
        let inner = bip32::DerivationPath::from_str(path)?;
        Ok(Arc::new(Self { inner }))
    }
}

/// Options for signing a PSET.
#[derive(uniffi::Object, Default)]
pub struct SignOptions {
    inner: lwk_signer::SignOptions,
}

#[uniffi::export]
impl SignOptions {
    /// The default options: sign only inputs with the default sighash.
    #[uniffi::constructor]
    pub fn new() -> Arc<Self> {
        Arc::new(Self::default())
    }

    /// Sign inputs with any sighash type.
    ///
    /// **Warning**: a non-default sighash lets others change the transaction;
    /// only use this after reviewing every input's sighash.
    #[uniffi::constructor]
    pub fn dangerous_allow_any_sighash() -> Arc<Self> {
        Arc::new(Self {
            inner: lwk_signer::SignOptions::dangerous_allow_any_sighash(),
        })
    }
}

/// A BIP purpose, selecting the account path of `Signer::keyorigin_xpub`.
#[derive(uniffi::Object)]
pub struct Bip {
    inner: lwk_common::Bip,
}

#[uniffi::export]
impl Bip {
    /// BIP49, for P2SH-P2WPKH accounts.
    #[uniffi::constructor]
    pub fn bip49() -> Arc<Self> {
        Arc::new(Self {
            inner: lwk_common::Bip::Bip49,
        })
    }

    /// BIP84, for P2WPKH accounts.
    #[uniffi::constructor]
    pub fn bip84() -> Arc<Self> {
        Arc::new(Self {
            inner: lwk_common::Bip::Bip84,
        })
    }
}

/// A software signer holding the keys of a mnemonic.
#[derive(uniffi::Object)]
pub struct Signer {
    inner: Arc<lwk_signer::SwSigner>,
}

#[uniffi::export]
impl Signer {
    /// Creates the signer of `mnemonic` (no BIP39 passphrase) for `network`.
    #[uniffi::constructor]
    pub fn new(mnemonic: &Mnemonic, network: &Network) -> Result<Arc<Self>, LwkError> {
        let inner =
            lwk_signer::SwSigner::new_with_network(&mnemonic.inner.to_string(), network.into())?;
        Ok(Arc::new(Self {
            inner: Arc::new(inner),
        }))
    }

    /// The master key fingerprint, as 8 hex characters.
    pub fn fingerprint(&self) -> String {
        self.inner.fingerprint().to_string()
    }

    /// Derives the BIP85 child mnemonic at `index` with `word_count` words (12 or 24).
    pub fn derive_bip85_mnemonic(
        &self,
        index: u32,
        word_count: u32,
    ) -> Result<Arc<Mnemonic>, LwkError> {
        let inner = self.inner.derive_bip85_mnemonic(index, word_count)?;
        Ok(Arc::new(Mnemonic { inner }))
    }

    /// The CT descriptor of the signer's P2WPKH account `account`
    /// (`m/84'/coin'/account'`, coin 1776 on Liquid, 1 elsewhere), blinded with
    /// the SLIP77 key of the seed.
    ///
    /// Fails if `account` is not below 2^31.
    pub fn wpkh_slip77_descriptor(&self, account: u32) -> Result<Arc<WolletDescriptor>, LwkError> {
        WolletDescriptor::new(&self.wpkh_slip77_descriptor_text(account)?)
    }

    /// The key origin and xpub of the first account of `bip`, like
    /// `"[73c5da0a/84h/1h/0h]tpub..."`.
    pub fn keyorigin_xpub(&self, bip: &Bip) -> Result<String, LwkError> {
        Ok(lwk_common::Signer::keyorigin_xpub(
            self.inner.as_ref(),
            bip.inner,
            self.inner.is_mainnet(),
        )?)
    }

    /// Signs every input of `pset` the signer can sign with the default sighash,
    /// returning the signed copy.
    ///
    /// Fails if no signature was added.
    pub async fn sign(&self, pset: &Pset) -> Result<Arc<Pset>, LwkError> {
        self.sign_pset(pset, lwk_signer::SignOptions::default())
            .await
    }

    /// Signs `pset` with `options`, returning the signed copy.
    ///
    /// Fails if no signature was added.
    pub async fn sign_with_options(
        &self,
        pset: &Pset,
        options: &SignOptions,
    ) -> Result<Arc<Pset>, LwkError> {
        self.sign_pset(pset, options.inner.clone()).await
    }

    /// Signs `message` with the key at `path`, Bitcoin "signmessage" style
    /// (compressed key, recoverable ECDSA), returning the base64 signature.
    pub async fn sign_message(
        &self,
        message: String,
        path: &DerivationPath,
    ) -> Result<String, LwkError> {
        let signer = Arc::clone(&self.inner);
        let path = path.inner.clone();
        runtime::blocking(move || {
            let signature = lwk_common::Signer::sign_message(signer.as_ref(), &message, &path)?;
            Ok(signature.to_string())
        })
        .await
    }
}

impl Signer {
    /// LWK's `singlesig_desc(.., Wpkh, Slip77)`, which hard-codes account 0,
    /// for any account: `ct(slip77(<key>),elwpkh([<fp>/84h/<coin>h/<account>h]<xpub>/<0;1>/*))#<checksum>`.
    fn wpkh_slip77_descriptor_text(&self, account: u32) -> Result<String, LwkError> {
        let signer = self.inner.as_ref();
        let coin_type = if signer.is_mainnet() { 1776 } else { 1 };
        let path = bip32::DerivationPath::from(vec![
            bip32::ChildNumber::from_hardened_idx(84)?,
            bip32::ChildNumber::from_hardened_idx(coin_type)?,
            bip32::ChildNumber::from_hardened_idx(account)?,
        ]);
        let xpub = lwk_common::Signer::derive_xpub(signer, &path)?;
        let blinding_key = lwk_common::Signer::slip77_master_blinding_key(signer)?;
        let fingerprint = signer.fingerprint();
        let descriptor = format!(
            "ct(slip77({blinding_key}),elwpkh([{fingerprint}/84h/{coin_type}h/{account}h]{xpub}/<0;1>/*))"
        );
        let checksum = desc_checksum(&descriptor).map_err(LwkError::debug)?;
        Ok(format!("{descriptor}#{checksum}"))
    }

    async fn sign_pset(
        &self,
        pset: &Pset,
        options: lwk_signer::SignOptions,
    ) -> Result<Arc<Pset>, LwkError> {
        let signer = Arc::clone(&self.inner);
        let mut pset = pset.inner.clone();
        runtime::blocking(move || {
            let added = signer.sign_with_options(&mut pset, &options)?;
            if added == 0 {
                return Err(LwkError::generic("No signature added"));
            }
            Ok(Arc::new(pset.into()))
        })
        .await
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use elements::bitcoin::secp256k1::Secp256k1;
    use elements::bitcoin::sign_message::{signed_msg_hash, MessageSignature};

    use super::*;

    pub(crate) const ABANDON: &str =
        "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

    pub(crate) fn testnet_signer() -> Arc<Signer> {
        Signer::new(&Mnemonic::new(ABANDON).unwrap(), &Network::testnet()).unwrap()
    }

    #[test]
    fn mnemonic_roundtrip() {
        let mnemonic = Mnemonic::new(ABANDON).unwrap();
        assert_eq!(mnemonic.to_string(), ABANDON);
        let from_entropy = Mnemonic::from_entropy(&[0; 16]).unwrap();
        assert_eq!(*from_entropy, *mnemonic);
        assert!(Mnemonic::new("abandon abandon").is_err());
        assert!(Mnemonic::from_entropy(&[0; 3]).is_err());
    }

    #[test]
    fn abandon_signer_keys() {
        let signer = testnet_signer();
        assert_eq!(signer.fingerprint(), "73c5da0a");
        assert_eq!(
            signer.keyorigin_xpub(&Bip::bip84()).unwrap(),
            "[73c5da0a/84h/1h/0h]tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M"
        );
        assert_eq!(
            signer.wpkh_slip77_descriptor(0).unwrap().to_string(),
            "ct(slip77(9c8e4f05c7711a98c838be228bcb84924d4570ca53f35fa1c793e58841d47023),elwpkh([73c5da0a/84'/1'/0']tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M/<0;1>/*))#2e4n992d"
        );
        let child = signer.derive_bip85_mnemonic(0, 12).unwrap();
        // BIP85 test vector for this seed, index 0, 12 words.
        assert_eq!(
            child.to_string(),
            "prosper short ramp prepare exchange stove life snack client enough purpose fold"
        );
        assert!(signer.derive_bip85_mnemonic(0, 13).is_err());
    }

    fn mainnet_signer() -> Arc<Signer> {
        Signer::new(&Mnemonic::new(ABANDON).unwrap(), &Network::mainnet()).unwrap()
    }

    #[test]
    fn account_zero_descriptor_matches_lwk_singlesig() {
        for signer in [mainnet_signer(), testnet_signer()] {
            let lwk = lwk_common::singlesig_desc(
                signer.inner.as_ref(),
                lwk_common::Singlesig::Wpkh,
                lwk_common::DescriptorBlindingKey::Slip77,
            )
            .unwrap();
            assert_eq!(signer.wpkh_slip77_descriptor_text(0).unwrap(), lwk);
            assert_eq!(
                signer.wpkh_slip77_descriptor(0).unwrap().to_string(),
                WolletDescriptor::new(&lwk).unwrap().to_string()
            );
        }
    }

    #[test]
    fn account_one_descriptor_derives_its_own_xpub() {
        for (signer, coin_type) in [(mainnet_signer(), 1776), (testnet_signer(), 1)] {
            let account_0 = signer.wpkh_slip77_descriptor_text(0).unwrap();
            let account_1 = signer.wpkh_slip77_descriptor_text(1).unwrap();
            assert!(account_1.contains(&format!("[73c5da0a/84h/{coin_type}h/1h]")));
            let xpub = |descriptor: &str| {
                let after_origin = descriptor.split(']').nth(1).unwrap();
                after_origin.split('/').next().unwrap().to_string()
            };
            assert_ne!(xpub(&account_0), xpub(&account_1));
            assert_eq!(
                xpub(&account_1),
                lwk_common::Signer::derive_xpub(
                    signer.inner.as_ref(),
                    &DerivationPath::new(&format!("m/84'/{coin_type}'/1'")).unwrap().inner
                )
                .unwrap()
                .to_string()
            );
            // The descriptor parses, so its checksum is valid.
            signer.wpkh_slip77_descriptor(1).unwrap();
        }
        assert!(testnet_signer().wpkh_slip77_descriptor(1 << 31).is_err());
    }

    #[test]
    fn sign_message_recovers_the_path_key() {
        let signer = testnet_signer();
        let path = DerivationPath::new("m/84'/1'/0'/0/0").unwrap();
        let message = "Lightspear sign-in";
        let signature = block_on(signer.sign_message(message.to_string(), &path)).unwrap();
        // Deterministic (RFC6979): signing twice gives the same signature.
        let again = block_on(signer.sign_message(message.to_string(), &path)).unwrap();
        assert_eq!(signature, again);

        let parsed = MessageSignature::from_str(&signature).unwrap();
        assert!(parsed.compressed);
        let secp = Secp256k1::verification_only();
        let recovered = parsed
            .recover_pubkey(&secp, signed_msg_hash(message))
            .unwrap();
        let xpub = lwk_common::Signer::derive_xpub(signer.inner.as_ref(), &path.inner).unwrap();
        assert_eq!(recovered.inner, xpub.public_key);
    }

    /// Drives a future that only awaits the crate runtime's join handles.
    pub(crate) fn block_on<F: Future>(future: F) -> F::Output {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(future)
    }
}
