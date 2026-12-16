use std::collections::{BTreeSet, HashMap};
use std::str::FromStr;
use std::sync::{Arc, OnceLock};

use bdk_wallet::KeychainKind;
use bdk_wallet::bitcoin::base64::Engine;
use bdk_wallet::bitcoin::base64::engine::general_purpose::STANDARD as BASE64;
use bdk_wallet::bitcoin::bip32::{
    ChainCode, ChildNumber, DerivationPath, Fingerprint, Xpriv, Xpub,
};
use bdk_wallet::bitcoin::hashes::Hash;
use bdk_wallet::bitcoin::psbt::{self, Psbt};
use bdk_wallet::bitcoin::secp256k1::ecdsa::{RecoverableSignature, RecoveryId};
use bdk_wallet::bitcoin::secp256k1::{Message, PublicKey, SecretKey};
use bdk_wallet::bitcoin::sighash::SighashCache;
use bdk_wallet::bitcoin::sign_message::signed_msg_hash;
use bdk_wallet::bitcoin::{
    Address, AddressType, CompressedPublicKey, EcdsaSighashType, PrivateKey, ScriptBuf, TxOut,
    Witness, consensus, ecdsa,
};
use bdk_wallet::miniscript::descriptor::checksum::desc_checksum;
use zeroize::Zeroizing;

use super::network::parse_unchecked;
use super::{BitcoinError, BitcoinKeychain, BitcoinNetwork, BitcoinPsbt, SECP};
use wallet_native_runtime as runtime;

/// How many addresses of each keychain `sign_psbt` matches an input's script
/// against when the input carries no BIP-32 derivation of this account (PSBTs
/// built by dapps). Computed once per signer, on the first such input.
pub(crate) const EXTERNAL_PSBT_LOOKAHEAD: u32 = 1_000;

/// The public descriptors of a BIP-84 account, with checksums.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinDescriptors {
    /// `wpkh([fp/84h/<coin>h/<account>h]xpub/0/*)#checksum`, the receive keychain.
    pub external: String,
    /// `wpkh([fp/84h/<coin>h/<account>h]xpub/1/*)#checksum`, the change keychain.
    pub internal: String,
}

/// The message signature formats.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum BitcoinMessageProtocol {
    /// BIP-137 "signmessage": a 65-byte recoverable ECDSA signature whose
    /// header (39..=42) marks a P2WPKH address, in base64.
    Ecdsa,
    /// BIP-322 simple: the witness of the virtual `to_sign` transaction,
    /// consensus-encoded, in base64 (no variant prefix).
    Bip322Simple,
}

/// The ECDSA sighash types a PSBT input can request.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum BitcoinSighashType {
    All,
    None,
    Single,
    AllAnyoneCanPay,
    NoneAnyoneCanPay,
    SingleAnyoneCanPay,
}

impl From<BitcoinSighashType> for EcdsaSighashType {
    fn from(sighash: BitcoinSighashType) -> Self {
        match sighash {
            BitcoinSighashType::All => EcdsaSighashType::All,
            BitcoinSighashType::None => EcdsaSighashType::None,
            BitcoinSighashType::Single => EcdsaSighashType::Single,
            BitcoinSighashType::AllAnyoneCanPay => EcdsaSighashType::AllPlusAnyoneCanPay,
            BitcoinSighashType::NoneAnyoneCanPay => EcdsaSighashType::NonePlusAnyoneCanPay,
            BitcoinSighashType::SingleAnyoneCanPay => EcdsaSighashType::SinglePlusAnyoneCanPay,
        }
    }
}

/// An extended private key wiped when dropped.
struct SecretXpriv(Xpriv);

impl Drop for SecretXpriv {
    fn drop(&mut self) {
        self.0.private_key.non_secure_erase();
        self.0.chain_code = ChainCode::from([0; 32]);
    }
}

/// A private key wiped when dropped.
struct SecretKeyGuard(SecretKey);

impl Drop for SecretKeyGuard {
    fn drop(&mut self) {
        self.0.non_secure_erase();
    }
}

/// The account key and what is derived from it, shared with signing work on
/// the blocking pool.
struct AccountKeys {
    network: BitcoinNetwork,
    fingerprint: Fingerprint,
    /// `m/84'/<coin>'/<account>'`.
    account_path: DerivationPath,
    xprv: SecretXpriv,
    xpub: Xpub,
    /// The P2WPKH scripts of the first `EXTERNAL_PSBT_LOOKAHEAD` addresses of
    /// each keychain, built on first use.
    scripts: OnceLock<HashMap<ScriptBuf, (KeychainKind, u32)>>,
}

fn chain_child(keychain: KeychainKind) -> ChildNumber {
    ChildNumber::Normal {
        index: match keychain {
            KeychainKind::External => 0,
            KeychainKind::Internal => 1,
        },
    }
}

fn normal_child(index: u32) -> Result<ChildNumber, BitcoinError> {
    ChildNumber::from_normal_idx(index)
        .map_err(|_| BitcoinError::invalid_argument(format!("index {index} is not below 2^31")))
}

fn p2wpkh_script(public_key: PublicKey) -> ScriptBuf {
    ScriptBuf::new_p2wpkh(&CompressedPublicKey(public_key).wpubkey_hash())
}

impl AccountKeys {
    fn new(mnemonic: &str, network: BitcoinNetwork, account: u32) -> Result<Self, BitcoinError> {
        let mnemonic = bip39::Mnemonic::from_str(mnemonic).map_err(|error| {
            let reason = match error {
                bip39::Error::BadWordCount(count) => format!("{count} words"),
                bip39::Error::UnknownWord(index) => {
                    format!("unknown word at position {}", index + 1)
                }
                bip39::Error::InvalidChecksum => "invalid checksum".to_owned(),
                _ => "not a BIP-39 English phrase".to_owned(),
            };
            BitcoinError::InvalidMnemonic { reason }
        })?;
        let account_child = ChildNumber::from_hardened_idx(account).map_err(|_| {
            BitcoinError::invalid_argument(format!("account {account} is not below 2^31"))
        })?;
        let seed = Zeroizing::new(mnemonic.to_seed_normalized(""));
        drop(mnemonic);

        let master = SecretXpriv(
            Xpriv::new_master(network.kind(), &seed[..])
                .map_err(|_| BitcoinError::signing("the seed does not give a valid master key"))?,
        );
        let fingerprint = master.0.fingerprint(&SECP);
        let account_path = DerivationPath::from(vec![
            ChildNumber::Hardened { index: 84 },
            ChildNumber::Hardened {
                index: network.coin_type(),
            },
            account_child,
        ]);
        let xprv = SecretXpriv(
            master
                .0
                .derive_priv(&SECP, &account_path)
                .map_err(|_| BitcoinError::signing("the account key cannot be derived"))?,
        );
        let xpub = Xpub::from_priv(&SECP, &xprv.0);
        Ok(Self {
            network,
            fingerprint,
            account_path,
            xprv,
            xpub,
            scripts: OnceLock::new(),
        })
    }

    fn descriptor(&self, keychain: u32) -> Result<String, BitcoinError> {
        let [purpose, coin, account] = self.account_path.as_ref() else {
            unreachable!("the account path has three steps");
        };
        let hardened = |child: &ChildNumber| match child {
            ChildNumber::Hardened { index } => *index,
            ChildNumber::Normal { index } => *index,
        };
        let descriptor = format!(
            "wpkh([{}/{}h/{}h/{}h]{}/{keychain}/*)",
            self.fingerprint,
            hardened(purpose),
            hardened(coin),
            hardened(account),
            self.xpub
        );
        let checksum =
            desc_checksum(&descriptor).map_err(|error| BitcoinError::InvalidDescriptor {
                msg: error.to_string(),
            })?;
        Ok(format!("{descriptor}#{checksum}"))
    }

    fn public_key(&self, keychain: KeychainKind, index: u32) -> Result<PublicKey, BitcoinError> {
        let path = [chain_child(keychain), normal_child(index)?];
        Ok(self
            .xpub
            .derive_pub(&SECP, &path)
            .map_err(|_| BitcoinError::invalid_argument("the key cannot be derived"))?
            .public_key)
    }

    fn secret_key(
        &self,
        keychain: KeychainKind,
        index: u32,
    ) -> Result<SecretKeyGuard, BitcoinError> {
        let path = [chain_child(keychain), normal_child(index)?];
        let child = SecretXpriv(
            self.xprv
                .0
                .derive_priv(&SECP, &path)
                .map_err(|_| BitcoinError::signing("the key cannot be derived"))?,
        );
        Ok(SecretKeyGuard(child.0.private_key))
    }

    fn address(&self, keychain: KeychainKind, index: u32) -> Result<Address, BitcoinError> {
        let public_key = CompressedPublicKey(self.public_key(keychain, index)?);
        Ok(Address::p2wpkh(&public_key, self.network.bdk()))
    }

    /// The (keychain, index) of a derivation path under this account, like
    /// `m/84'/0'/0'/1/5`.
    fn account_child(&self, path: &DerivationPath) -> Option<(KeychainKind, u32)> {
        let steps = path.as_ref();
        let (prefix, rest) = steps.split_at_checked(3)?;
        if prefix != self.account_path.as_ref() {
            return None;
        }
        match rest {
            [
                ChildNumber::Normal { index: 0 },
                ChildNumber::Normal { index },
            ] => Some((KeychainKind::External, *index)),
            [
                ChildNumber::Normal { index: 1 },
                ChildNumber::Normal { index },
            ] => Some((KeychainKind::Internal, *index)),
            _ => None,
        }
    }

    fn scripts(&self) -> &HashMap<ScriptBuf, (KeychainKind, u32)> {
        self.scripts.get_or_init(|| {
            let mut scripts = HashMap::with_capacity(2 * EXTERNAL_PSBT_LOOKAHEAD as usize);
            for keychain in [KeychainKind::External, KeychainKind::Internal] {
                let Ok(chain) = self.xpub.derive_pub(&SECP, &[chain_child(keychain)]) else {
                    continue;
                };
                for index in 0..EXTERNAL_PSBT_LOOKAHEAD {
                    if let Ok(child) = chain.derive_pub(&SECP, &[ChildNumber::Normal { index }]) {
                        scripts.insert(p2wpkh_script(child.public_key), (keychain, index));
                    }
                }
            }
            scripts
        })
    }

    /// The account key that `script` (a P2WPKH output script) pays, found
    /// from the input's BIP-32 derivations, else among the first
    /// `EXTERNAL_PSBT_LOOKAHEAD` addresses of each keychain.
    fn owner_of(&self, input: &psbt::Input, script: &ScriptBuf) -> Option<(KeychainKind, u32)> {
        if !script.is_p2wpkh() {
            return None;
        }
        let from_derivation = input
            .bip32_derivation
            .iter()
            .filter(|(_, (fingerprint, _))| *fingerprint == self.fingerprint)
            .filter_map(|(public_key, (_, path))| {
                let (keychain, index) = self.account_child(path)?;
                let derived = self.public_key(keychain, index).ok()?;
                (derived == *public_key && p2wpkh_script(derived) == *script)
                    .then_some((keychain, index))
            })
            .next();
        from_derivation.or_else(|| self.scripts().get(script).copied())
    }

    /// The output an input spends, from `witness_utxo` and/or
    /// `non_witness_utxo` (which must agree).
    fn spent_output(psbt: &Psbt, index: usize) -> Result<Option<TxOut>, BitcoinError> {
        let input = &psbt.inputs[index];
        let prevout = psbt.unsigned_tx.input[index].previous_output;
        let from_tx = match &input.non_witness_utxo {
            Some(tx) => {
                if tx.compute_txid() != prevout.txid {
                    return Err(BitcoinError::invalid_psbt(format!(
                        "input {index}: non_witness_utxo is not the spent transaction"
                    )));
                }
                let output = tx.output.get(prevout.vout as usize).ok_or_else(|| {
                    BitcoinError::invalid_psbt(format!(
                        "input {index}: the spent output is missing"
                    ))
                })?;
                Some(output.clone())
            }
            None => None,
        };
        match (&input.witness_utxo, from_tx) {
            (Some(witness), Some(full)) if *witness != full => Err(BitcoinError::invalid_psbt(
                format!("input {index}: witness_utxo and non_witness_utxo disagree"),
            )),
            (Some(witness), _) => Ok(Some(witness.clone())),
            (None, full) => Ok(full),
        }
    }

    fn sign_psbt(
        &self,
        mut psbt: Psbt,
        input_indices: Option<Vec<u32>>,
        allowed_sighash: Option<EcdsaSighashType>,
    ) -> Result<Psbt, BitcoinError> {
        let count = psbt.inputs.len();
        let listed = match &input_indices {
            Some(indices) => {
                let mut listed = BTreeSet::new();
                for &index in indices {
                    if index as usize >= count {
                        return Err(BitcoinError::invalid_argument(format!(
                            "input {index} is outside the PSBT ({count} inputs)"
                        )));
                    }
                    listed.insert(index as usize);
                }
                Some(listed)
            }
            None => None,
        };
        let candidates: Vec<usize> = match &listed {
            Some(listed) => listed.iter().copied().collect(),
            None => (0..count).collect(),
        };

        let mut signed = 0;
        let mut cache = SighashCache::new(psbt.unsigned_tx.clone());
        for index in candidates {
            let input = &psbt.inputs[index];
            if input.final_script_witness.is_some() || input.final_script_sig.is_some() {
                continue;
            }
            let owner = Self::spent_output(&psbt, index)?
                .and_then(|spent| Some((self.owner_of(input, &spent.script_pubkey)?, spent)));
            let Some(((keychain, child), spent)) = owner else {
                if listed.is_some() {
                    return Err(BitcoinError::signing(format!(
                        "input {index} is not a P2WPKH input of this account"
                    )));
                }
                continue;
            };

            let sighash_type = match input.sighash_type {
                None => EcdsaSighashType::All,
                Some(requested) => requested.ecdsa_hash_ty().map_err(|_| {
                    BitcoinError::signing(format!("input {index} requests an invalid sighash type"))
                })?,
            };
            if sighash_type != EcdsaSighashType::All && Some(sighash_type) != allowed_sighash {
                return Err(BitcoinError::signing(format!(
                    "input {index} requests sighash {sighash_type}, which was not allowed"
                )));
            }

            let sighash = cache
                .p2wpkh_signature_hash(index, &spent.script_pubkey, spent.value, sighash_type)
                .map_err(|error| BitcoinError::signing(format!("input {index}: {error}")))?;
            let secret_key = self.secret_key(keychain, child)?;
            let message = Message::from_digest(sighash.to_byte_array());
            let signature = ecdsa::Signature {
                signature: SECP.sign_ecdsa_low_r(&message, &secret_key.0),
                sighash_type,
            };
            let public_key = secret_key.0.public_key(&SECP);
            drop(secret_key);

            // Finalize (BIP-174): a P2WPKH input is complete with one signature.
            let input = &mut psbt.inputs[index];
            input.final_script_witness = Some(Witness::p2wpkh(&signature, &public_key));
            input.partial_sigs.clear();
            input.sighash_type = None;
            input.redeem_script = None;
            input.witness_script = None;
            input.bip32_derivation.clear();
            signed += 1;
        }

        if signed == 0 && listed.is_none() {
            return Err(BitcoinError::signing(
                "no unsigned input of the PSBT belongs to this account",
            ));
        }
        Ok(psbt)
    }

    fn sign_message(
        &self,
        message: &str,
        keychain: KeychainKind,
        index: u32,
        protocol: BitcoinMessageProtocol,
    ) -> Result<String, BitcoinError> {
        let secret_key = self.secret_key(keychain, index)?;
        match protocol {
            BitcoinMessageProtocol::Ecdsa => {
                let digest = Message::from_digest(signed_msg_hash(message).to_byte_array());
                let (recovery_id, compact) = SECP
                    .sign_ecdsa_recoverable(&digest, &secret_key.0)
                    .serialize_compact();
                let mut signature = [0u8; 65];
                // BIP-137: 39 + recovery id marks a P2WPKH (bech32) address.
                signature[0] = 39 + recovery_id.to_i32() as u8;
                signature[1..].copy_from_slice(&compact);
                Ok(BASE64.encode(signature))
            }
            BitcoinMessageProtocol::Bip322Simple => {
                let address = self.address(keychain, index)?;
                let mut private_key = PrivateKey::new(secret_key.0, self.network.kind());
                let witness = bip322::sign_simple(&address, message, &[private_key], None);
                private_key.inner.non_secure_erase();
                let witness = witness.map_err(|error| BitcoinError::signing(error.to_string()))?;
                Ok(BASE64.encode(consensus::serialize(&witness)))
            }
        }
    }
}

/// The signer of one BIP-84 account (`m/84'/<coin>'/<account>'`, coin 0 on
/// mainnet and 1 on test networks) of a BIP-39 phrase with no passphrase.
///
/// It keeps only the account's extended private key, wiped when dropped; the
/// phrase and seed are wiped once it is derived. No method returns private
/// key material.
#[derive(uniffi::Object)]
pub struct BitcoinSigner {
    keys: Arc<AccountKeys>,
}

#[uniffi::export]
impl BitcoinSigner {
    /// Derives account `account` of `mnemonic` on `network`.
    ///
    /// Fails with `InvalidMnemonic` for an invalid phrase and
    /// `InvalidArgument` when `account` is not below 2^31.
    #[uniffi::constructor]
    pub fn new(
        mnemonic: String,
        network: BitcoinNetwork,
        account: u32,
    ) -> Result<Arc<Self>, BitcoinError> {
        let mnemonic = Zeroizing::new(mnemonic);
        Ok(Arc::new(Self {
            keys: Arc::new(AccountKeys::new(&mnemonic, network, account)?),
        }))
    }

    /// The master key fingerprint, as 8 hex characters.
    pub fn fingerprint(&self) -> String {
        self.keys.fingerprint.to_string()
    }

    /// The account's public descriptors, the input of `BitcoinWallet`.
    pub fn descriptors(&self) -> Result<BitcoinDescriptors, BitcoinError> {
        Ok(BitcoinDescriptors {
            external: self.keys.descriptor(0)?,
            internal: self.keys.descriptor(1)?,
        })
    }

    /// The address at `index` of `keychain`.
    pub fn address(&self, keychain: BitcoinKeychain, index: u32) -> Result<String, BitcoinError> {
        Ok(self.keys.address(keychain.into(), index)?.to_string())
    }

    /// Signs and finalizes the P2WPKH inputs of `psbt` that spend this
    /// account's keys, returning the signed copy; other inputs are untouched.
    ///
    /// An input is this account's when one of its BIP-32 derivations is a key
    /// of the account whose P2WPKH script is the spent output's, or, for PSBTs
    /// without derivations (dapps), when the spent output (`witness_utxo` or
    /// `non_witness_utxo`) pays one of the first 1,000 addresses of either
    /// keychain.
    ///
    /// - `input_indices`: sign only these inputs; each must be an unsigned
    ///   input of this account, or the call fails. When `None`, signs every
    ///   input of this account and fails if there is none.
    /// - `allowed_sighash`: an input requesting a sighash other than ALL is
    ///   refused unless it requests exactly this type.
    pub async fn sign_psbt(
        &self,
        psbt: &BitcoinPsbt,
        input_indices: Option<Vec<u32>>,
        allowed_sighash: Option<BitcoinSighashType>,
    ) -> Result<Arc<BitcoinPsbt>, BitcoinError> {
        let keys = Arc::clone(&self.keys);
        let psbt = psbt.inner.clone();
        let signed = runtime::blocking(move || {
            keys.sign_psbt(psbt, input_indices, allowed_sighash.map(Into::into))
        })
        .await?;
        Ok(Arc::new(BitcoinPsbt { inner: signed }))
    }

    /// Signs `message` with the key of the address at `index` of `keychain`,
    /// returning the base64 signature in `protocol`'s format.
    pub async fn sign_message(
        &self,
        message: String,
        keychain: BitcoinKeychain,
        index: u32,
        protocol: BitcoinMessageProtocol,
    ) -> Result<String, BitcoinError> {
        let keys = Arc::clone(&self.keys);
        runtime::blocking(move || keys.sign_message(&message, keychain.into(), index, protocol))
            .await
    }
}

/// Whether `signature` (base64, in `protocol`'s format) signs `message` for
/// `address` (of any network).
///
/// ECDSA accepts any BIP-137 header of a compressed key whose P2PKH,
/// P2SH-P2WPKH or P2WPKH address (whichever `address` is) matches, as wallets
/// disagree on the header of segwit addresses. Fails only when `address` does
/// not parse; a malformed signature is `false`.
#[uniffi::export]
pub fn bitcoin_verify_message(
    address: String,
    message: String,
    signature: String,
    protocol: BitcoinMessageProtocol,
) -> Result<bool, BitcoinError> {
    let address = parse_unchecked(&address)?.assume_checked();
    Ok(match protocol {
        BitcoinMessageProtocol::Ecdsa => verify_ecdsa(&address, &message, &signature),
        BitcoinMessageProtocol::Bip322Simple => matches!(
            bip322::verify_simple_encoded(&address.to_string(), &message, &signature),
            Ok(bip322::Verification::Valid { .. })
        ),
    })
}

fn verify_ecdsa(address: &Address, message: &str, signature: &str) -> bool {
    let Ok(bytes) = BASE64.decode(signature.trim()) else {
        return false;
    };
    let Ok(bytes) = <[u8; 65]>::try_from(bytes.as_slice()) else {
        return false;
    };
    let header = bytes[0];
    if !(27..=42).contains(&header) {
        return false;
    }
    let compressed = header >= 31;
    let Ok(recovery_id) = RecoveryId::from_i32(i32::from((header - 27) & 3)) else {
        return false;
    };
    let Ok(recoverable) = RecoverableSignature::from_compact(&bytes[1..], recovery_id) else {
        return false;
    };
    let digest = Message::from_digest(signed_msg_hash(message).to_byte_array());
    let Ok(public_key) = SECP.recover_ecdsa(&digest, &recoverable) else {
        return false;
    };
    let expected = match address.address_type() {
        Some(AddressType::P2pkh) => ScriptBuf::new_p2pkh(
            &bdk_wallet::bitcoin::PublicKey {
                compressed,
                inner: public_key,
            }
            .pubkey_hash(),
        ),
        Some(AddressType::P2wpkh) if compressed => p2wpkh_script(public_key),
        Some(AddressType::P2sh) if compressed => {
            ScriptBuf::new_p2sh(&p2wpkh_script(public_key).script_hash())
        }
        _ => return false,
    };
    expected == address.script_pubkey()
}

#[cfg(test)]
pub(crate) mod tests {
    use super::super::BitcoinWallet;
    use bdk_wallet::bitcoin::base58;
    use bdk_wallet::bitcoin::{
        Amount, OutPoint, Sequence, Transaction, TxIn, Txid, absolute, transaction,
    };

    use super::*;

    pub(crate) const ABANDON: &str = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
    pub(crate) const OTHER: &str =
        "legal winner thank year wave sausage worth useful legal winner thank yellow";

    pub(crate) fn signer(
        mnemonic: &str,
        network: BitcoinNetwork,
        account: u32,
    ) -> Arc<BitcoinSigner> {
        BitcoinSigner::new(mnemonic.to_owned(), network, account).unwrap()
    }

    /// Drives a future that only awaits the crate runtime's join handles.
    pub(crate) fn block_on<F: Future>(future: F) -> F::Output {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(future)
    }

    /// The BIP-84 zpub as an xpub (same key, the xpub version bytes).
    fn zpub_to_xpub(zpub: &str) -> String {
        let mut data = base58::decode_check(zpub).unwrap();
        data[..4].copy_from_slice(&[0x04, 0x88, 0xb2, 0x1e]);
        base58::encode_check(&data)
    }

    #[test]
    fn bip84_vectors() {
        let mainnet = signer(ABANDON, BitcoinNetwork::Mainnet, 0);
        assert_eq!(mainnet.fingerprint(), "73c5da0a");
        let xpub = zpub_to_xpub(
            "zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs",
        );
        let descriptors = mainnet.descriptors().unwrap();
        assert!(
            descriptors
                .external
                .starts_with(&format!("wpkh([73c5da0a/84h/0h/0h]{xpub}/0/*)#"))
        );
        assert!(
            descriptors
                .internal
                .starts_with(&format!("wpkh([73c5da0a/84h/0h/0h]{xpub}/1/*)#"))
        );
        assert_eq!(
            mainnet.address(BitcoinKeychain::External, 0).unwrap(),
            "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu"
        );
        assert_eq!(
            mainnet.address(BitcoinKeychain::Internal, 0).unwrap(),
            "bc1q8c6fshw2dlwun7ekn9qwf37cu2rn755upcp6el"
        );

        let account_1 = signer(ABANDON, BitcoinNetwork::Mainnet, 1)
            .descriptors()
            .unwrap();
        assert!(
            account_1
                .external
                .starts_with("wpkh([73c5da0a/84h/0h/1h]xpub")
        );
        assert_ne!(account_1.external, descriptors.external);

        let testnet = signer(ABANDON, BitcoinNetwork::Testnet, 0);
        assert!(
            testnet
                .descriptors()
                .unwrap()
                .external
                .starts_with("wpkh([73c5da0a/84h/1h/0h]tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M/0/*)#")
        );
        assert_eq!(
            testnet.address(BitcoinKeychain::External, 0).unwrap(),
            "tb1q6rz28mcfaxtmd6v789l9rrlrusdprr9pqcpvkl"
        );
        // Every test network uses coin type 1.
        assert_eq!(
            signer(ABANDON, BitcoinNetwork::Signet, 0)
                .descriptors()
                .unwrap(),
            testnet.descriptors().unwrap()
        );
    }

    #[test]
    fn descriptors_parse_with_their_checksum() {
        let descriptors = signer(ABANDON, BitcoinNetwork::Mainnet, 3)
            .descriptors()
            .unwrap();
        for descriptor in [descriptors.external, descriptors.internal] {
            let (parsed, keymap) =
                bdk_wallet::descriptor::ExtendedDescriptor::parse_descriptor(&SECP, &descriptor)
                    .unwrap();
            assert!(keymap.is_empty());
            assert_eq!(
                parsed.to_string().split('#').next(),
                descriptor
                    .replace("h/", "'/")
                    .replace("h]", "']")
                    .split('#')
                    .next()
            );
        }
    }

    #[test]
    fn rejects_bad_input() {
        assert!(matches!(
            BitcoinSigner::new(ABANDON.to_owned(), BitcoinNetwork::Mainnet, 1 << 31),
            Err(BitcoinError::InvalidArgument { .. })
        ));
        let invalid = ABANDON.replace("about", "abandon");
        let error = BitcoinSigner::new(invalid, BitcoinNetwork::Mainnet, 0)
            .err()
            .unwrap();
        assert!(matches!(error, BitcoinError::InvalidMnemonic { .. }));
        assert!(!error.to_string().contains("abandon"));
        let error = BitcoinSigner::new("abandon zzzz".to_owned(), BitcoinNetwork::Mainnet, 0)
            .err()
            .unwrap();
        assert!(!error.to_string().contains("zzzz"));
        let mainnet = signer(ABANDON, BitcoinNetwork::Mainnet, 0);
        assert!(mainnet.address(BitcoinKeychain::External, 1 << 31).is_err());
    }

    #[test]
    fn signs_and_verifies_messages() {
        let signer = signer(ABANDON, BitcoinNetwork::Mainnet, 0);
        let address = signer.address(BitcoinKeychain::External, 0).unwrap();
        let other = signer.address(BitcoinKeychain::External, 1).unwrap();
        for protocol in [
            BitcoinMessageProtocol::Ecdsa,
            BitcoinMessageProtocol::Bip322Simple,
        ] {
            let signature = block_on(signer.sign_message(
                "Hello World".to_owned(),
                BitcoinKeychain::External,
                0,
                protocol,
            ))
            .unwrap();
            let verify = |address: &str, message: &str| {
                bitcoin_verify_message(
                    address.to_owned(),
                    message.to_owned(),
                    signature.clone(),
                    protocol,
                )
                .unwrap()
            };
            assert!(verify(&address, "Hello World"), "{protocol:?}");
            assert!(!verify(&address, "Hello World!"), "{protocol:?}");
            assert!(!verify(&other, "Hello World"), "{protocol:?}");
        }

        let ecdsa = block_on(signer.sign_message(
            "Hello World".to_owned(),
            BitcoinKeychain::External,
            0,
            BitcoinMessageProtocol::Ecdsa,
        ))
        .unwrap();
        let header = BASE64.decode(&ecdsa).unwrap()[0];
        assert!((39..=42).contains(&header));

        // The BIP-322 spec's "Hello World" vector (a key that is not ours).
        assert!(
            bitcoin_verify_message(
                "bc1q9vza2e8x573nczrlzms0wvx3gsqjx7vavgkx0l".to_owned(),
                "Hello World".to_owned(),
                "AkcwRAIgZRfIY3p7/DoVTty6YZbWS71bc5Vct9p9Fia83eRmw2QCICK/ENGfwLtptFluMGs2KsqoNSk89pO7F29zJLUx9a/sASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI=".to_owned(),
                BitcoinMessageProtocol::Bip322Simple,
            )
            .unwrap()
        );
        assert!(
            bitcoin_verify_message(
                "not an address".to_owned(),
                String::new(),
                String::new(),
                BitcoinMessageProtocol::Ecdsa
            )
            .is_err()
        );
        assert!(
            !bitcoin_verify_message(
                address,
                "Hello World".to_owned(),
                "!!".to_owned(),
                BitcoinMessageProtocol::Ecdsa
            )
            .unwrap()
        );
    }

    fn funding_tx(outputs: Vec<TxOut>, seed: u8) -> Transaction {
        Transaction {
            version: transaction::Version::TWO,
            lock_time: absolute::LockTime::ZERO,
            input: vec![TxIn {
                previous_output: OutPoint::new(Txid::from_byte_array([seed; 32]), 0),
                sequence: Sequence::MAX,
                ..TxIn::default()
            }],
            output: outputs,
        }
    }

    #[test]
    fn signs_only_its_inputs_of_an_external_psbt() {
        let network = BitcoinNetwork::Regtest;
        let ours = signer(ABANDON, network, 0);
        let theirs = signer(OTHER, network, 0);
        let pay = |signer: &BitcoinSigner, index: u32, sats: u64| TxOut {
            value: Amount::from_sat(sats),
            script_pubkey: signer
                .keys
                .address(KeychainKind::External, index)
                .unwrap()
                .script_pubkey(),
        };
        // Our input pays receive address 7: no BIP-32 derivation, found by script.
        let ours_prev = funding_tx(vec![pay(&ours, 7, 60_000)], 1);
        let theirs_prev = funding_tx(vec![pay(&theirs, 0, 40_000)], 2);
        let spend = Transaction {
            version: transaction::Version::TWO,
            lock_time: absolute::LockTime::ZERO,
            input: [&theirs_prev, &ours_prev]
                .iter()
                .map(|prev| TxIn {
                    previous_output: OutPoint::new(prev.compute_txid(), 0),
                    sequence: Sequence::ENABLE_RBF_NO_LOCKTIME,
                    ..TxIn::default()
                })
                .collect(),
            output: vec![pay(&theirs, 1, 99_000)],
        };
        let mut psbt = Psbt::from_unsigned_tx(spend).unwrap();
        psbt.inputs[0].witness_utxo = Some(theirs_prev.output[0].clone());
        psbt.inputs[1].witness_utxo = Some(ours_prev.output[0].clone());
        let psbt = BitcoinPsbt { inner: psbt };

        let signed = block_on(ours.sign_psbt(&psbt, None, None)).unwrap();
        assert!(signed.inner.inputs[0].final_script_witness.is_none());
        assert!(signed.inner.inputs[0].partial_sigs.is_empty());
        assert!(signed.inner.inputs[1].final_script_witness.is_some());

        // Listing the foreign input fails; listing ours signs only it.
        assert!(matches!(
            block_on(ours.sign_psbt(&psbt, Some(vec![0]), None)),
            Err(BitcoinError::Signing { .. })
        ));
        assert!(block_on(ours.sign_psbt(&psbt, Some(vec![2]), None)).is_err());
        let only = block_on(ours.sign_psbt(&psbt, Some(vec![1]), None)).unwrap();
        assert_eq!(only.inner, signed.inner);

        // The other signer completes the transaction. BDK accepts a spend of
        // a wallet's output only with a valid signature.
        let both = block_on(theirs.sign_psbt(&signed, None, None)).unwrap();
        let tx_hex = both.extract_tx_hex().unwrap();
        let wallet = BitcoinWallet::new(ours.descriptors().unwrap(), network).unwrap();
        wallet
            .next_unused_address(BitcoinKeychain::External)
            .unwrap();
        assert!(
            wallet
                .apply_unconfirmed(consensus::encode::serialize_hex(&ours_prev), 1)
                .unwrap()
        );
        assert!(wallet.apply_unconfirmed(tx_hex, 2).unwrap());
        assert_eq!(wallet.balance().unwrap().total, 0);

        // Nothing of ours left to sign.
        assert!(block_on(ours.sign_psbt(&both, None, None)).is_err());

        // A non-ALL sighash is refused unless allowed.
        let mut single = psbt.inner.clone();
        single.inputs[1].sighash_type = Some(EcdsaSighashType::SinglePlusAnyoneCanPay.into());
        let single = BitcoinPsbt { inner: single };
        assert!(block_on(ours.sign_psbt(&single, None, None)).is_err());
        assert!(block_on(ours.sign_psbt(&single, None, Some(BitcoinSighashType::None))).is_err());
        let signed =
            block_on(ours.sign_psbt(&single, None, Some(BitcoinSighashType::SingleAnyoneCanPay)))
                .unwrap();
        let witness = signed.inner.inputs[1]
            .final_script_witness
            .as_ref()
            .unwrap();
        assert_eq!(
            *witness.nth(0).unwrap().last().unwrap(),
            EcdsaSighashType::SinglePlusAnyoneCanPay as u8
        );
    }
}
