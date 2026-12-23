// Adapted from LWK's lwk_bindings (MIT OR BSD-2-Clause).

use std::collections::HashMap;
use std::fmt::{self, Display};
use std::sync::Arc;

use elements::bitcoin::secp256k1;
use elements::hex::DisplayHex;
use elements::pset::serialize::{Deserialize, Serialize};
use elements::AddressParams;

use super::{AssetBlindingFactor, AssetId, LwkError, Network, ValueBlindingFactor};

/// A Liquid address, confidential or not.
#[derive(uniffi::Object, Debug)]
#[uniffi::export(Display)]
pub struct Address {
    pub(crate) inner: elements::Address,
}

impl Display for Address {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

impl From<elements::Address> for Address {
    fn from(inner: elements::Address) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl Address {
    /// Parses an address of any network. Use `parse()` to also check the network.
    #[uniffi::constructor]
    pub fn new(s: &str) -> Result<Arc<Self>, LwkError> {
        Ok(Arc::new(s.parse::<elements::Address>()?.into()))
    }

    /// Parses a confidential address and checks it belongs to `network`
    /// (testnet and regtest addresses share the non-mainnet check).
    #[uniffi::constructor]
    pub fn parse(s: &str, network: &Network) -> Result<Arc<Self>, LwkError> {
        let address = lwk_common::Address::parse(s, network.into())?;
        Ok(Arc::new(elements::Address::from(address).into()))
    }

    /// The script pubkey the address pays to.
    pub fn script_pubkey(&self) -> Arc<Script> {
        Arc::new(self.inner.script_pubkey().into())
    }

    /// Whether the address carries a blinding key.
    pub fn is_blinded(&self) -> bool {
        self.inner.is_blinded()
    }

    /// Whether the address is a Liquid mainnet address.
    pub fn is_mainnet(&self) -> bool {
        self.inner.params == &AddressParams::LIQUID
    }

    /// The same address without its blinding key.
    pub fn to_unconfidential(&self) -> Arc<Self> {
        Arc::new(self.inner.to_unconfidential().into())
    }
}

/// A script, displayed as hex.
#[derive(uniffi::Object, Debug)]
#[uniffi::export(Display)]
pub struct Script {
    pub(crate) inner: elements::Script,
}

impl Display for Script {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:x}", self.inner)
    }
}

impl From<elements::Script> for Script {
    fn from(inner: elements::Script) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl Script {
    /// Creates a script from its hex encoding (as returned by `toString()`).
    #[uniffi::constructor]
    pub fn new(hex: &str) -> Result<Arc<Self>, LwkError> {
        let bytes = elements::hex::decode_to_vec(hex).map_err(LwkError::debug)?;
        Ok(Arc::new(elements::Script::from(bytes).into()))
    }

    /// The raw script bytes (empty for a fee output).
    pub fn bytes(&self) -> Vec<u8> {
        self.inner.as_bytes().to_vec()
    }
}

/// A transaction identifier, displayed as hex.
#[derive(uniffi::Object, PartialEq, Eq, Debug)]
#[uniffi::export(Display, Eq)]
pub struct Txid {
    inner: elements::Txid,
}

impl Display for Txid {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

impl From<elements::Txid> for Txid {
    fn from(inner: elements::Txid) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl Txid {
    /// Parses a txid from its hex string.
    #[uniffi::constructor]
    pub fn from_string(s: &str) -> Result<Arc<Self>, LwkError> {
        let txid: elements::Txid = s.parse().map_err(LwkError::debug)?;
        Ok(Arc::new(txid.into()))
    }
}

/// A reference to a transaction output, displayed as `[elements]txid:vout`.
#[derive(uniffi::Object, Debug)]
#[uniffi::export(Display)]
pub struct OutPoint {
    pub(crate) inner: elements::OutPoint,
}

impl Display for OutPoint {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

#[uniffi::export]
impl OutPoint {
    /// Parses `"txid:vout"`, optionally prefixed with `[elements]`.
    #[uniffi::constructor]
    pub fn new(s: &str) -> Result<Arc<Self>, LwkError> {
        Ok(Arc::new(Self { inner: s.parse()? }))
    }

    /// The transaction id.
    pub fn txid(&self) -> Arc<Txid> {
        Arc::new(self.inner.txid.into())
    }

    /// The output index.
    pub fn vout(&self) -> u32 {
        self.inner.vout
    }
}

/// A Liquid transaction, displayed as its consensus hex.
#[derive(uniffi::Object, PartialEq, Eq, Debug, Clone)]
#[uniffi::export(Display)]
pub struct Transaction {
    pub(crate) inner: elements::Transaction,
}

impl Display for Transaction {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner.serialize().to_lower_hex_string())
    }
}

impl From<elements::Transaction> for Transaction {
    fn from(inner: elements::Transaction) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl Transaction {
    /// Parses a transaction from its consensus hex (as returned by `toString()`).
    #[uniffi::constructor]
    pub fn from_string(hex: &str) -> Result<Arc<Self>, LwkError> {
        let bytes = elements::hex::decode_to_vec(hex).map_err(LwkError::debug)?;
        Ok(Arc::new(elements::Transaction::deserialize(&bytes)?.into()))
    }

    /// The transaction id.
    pub fn txid(&self) -> Arc<Txid> {
        Arc::new(self.inner.txid().into())
    }

    /// The consensus-encoded bytes.
    pub fn to_bytes(&self) -> Vec<u8> {
        self.inner.serialize()
    }

    /// Copies of the outputs.
    ///
    /// lwk_wasm exposed this as the `outputs` property.
    pub fn outputs(&self) -> Vec<Arc<TxOut>> {
        self.inner
            .output
            .iter()
            .map(|output| Arc::new(TxOut { inner: output.clone() }))
            .collect()
    }
}

/// A transaction output.
#[derive(uniffi::Object, Debug)]
pub struct TxOut {
    inner: elements::TxOut,
}

#[uniffi::export]
impl TxOut {
    /// The script pubkey (empty for the fee output).
    pub fn script_pubkey(&self) -> Arc<Script> {
        Arc::new(self.inner.script_pubkey.clone().into())
    }

    /// Whether this is the fee output.
    pub fn is_fee(&self) -> bool {
        self.inner.is_fee()
    }

    /// Whether the asset or the value is blinded.
    pub fn is_partially_blinded(&self) -> bool {
        self.inner.is_partially_blinded()
    }

    /// The asset, when explicit.
    pub fn asset(&self) -> Option<AssetId> {
        self.inner.asset.explicit().map(Into::into)
    }

    /// The value in satoshi, when explicit.
    pub fn value(&self) -> Option<u64> {
        self.inner.value.explicit()
    }

    /// Unblinds the output with its private blinding key.
    ///
    /// A single rangeproof rewind (sub-millisecond), so it stays synchronous like
    /// lwk_wasm's.
    pub fn unblind(&self, secret_key: &SecretKey) -> Result<Arc<TxOutSecrets>, LwkError> {
        let secrets = self.inner.unblind(&lwk_wollet::EC, secret_key.inner)?;
        Ok(Arc::new(secrets.into()))
    }
}

/// A secp256k1 secret key, for example an output's private blinding key.
#[derive(uniffi::Object, PartialEq, Eq, Debug)]
pub struct SecretKey {
    inner: secp256k1::SecretKey,
}

#[uniffi::export]
impl SecretKey {
    /// Creates a secret key from its 32 bytes.
    #[uniffi::constructor]
    pub fn from_bytes(bytes: &[u8]) -> Result<Arc<Self>, LwkError> {
        let inner = secp256k1::SecretKey::from_slice(bytes).map_err(LwkError::debug)?;
        Ok(Arc::new(Self { inner }))
    }
}

/// The unblinded asset and value of an output, with their blinding factors.
#[derive(uniffi::Object, PartialEq, Eq, Debug)]
pub struct TxOutSecrets {
    pub(crate) inner: elements::TxOutSecrets,
}

impl From<elements::TxOutSecrets> for TxOutSecrets {
    fn from(inner: elements::TxOutSecrets) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl TxOutSecrets {
    /// Secrets of a blinded output.
    #[uniffi::constructor]
    pub fn new(
        asset: AssetId,
        asset_blinding_factor: &AssetBlindingFactor,
        value: u64,
        value_blinding_factor: &ValueBlindingFactor,
    ) -> Arc<Self> {
        Arc::new(
            elements::TxOutSecrets::new(
                asset.into(),
                asset_blinding_factor.inner,
                value,
                value_blinding_factor.inner,
            )
            .into(),
        )
    }

    /// Secrets of an explicit output (zero blinding factors).
    #[uniffi::constructor]
    pub fn from_explicit(asset: AssetId, value: u64) -> Arc<Self> {
        Arc::new(
            elements::TxOutSecrets::new(
                asset.into(),
                elements::confidential::AssetBlindingFactor::zero(),
                value,
                elements::confidential::ValueBlindingFactor::zero(),
            )
            .into(),
        )
    }

    /// The asset.
    pub fn asset(&self) -> AssetId {
        self.inner.asset.into()
    }

    /// The asset blinding factor.
    pub fn asset_blinding_factor(&self) -> Arc<AssetBlindingFactor> {
        Arc::new(self.inner.asset_bf.into())
    }

    /// The value in satoshi.
    pub fn value(&self) -> u64 {
        self.inner.value
    }

    /// The value blinding factor.
    pub fn value_blinding_factor(&self) -> Arc<ValueBlindingFactor> {
        Arc::new(self.inner.value_bf.into())
    }

    /// Whether both blinding factors are zero (the output is explicit).
    pub fn is_explicit(&self) -> bool {
        self.inner.asset_bf == elements::confidential::AssetBlindingFactor::zero()
            && self.inner.value_bf == elements::confidential::ValueBlindingFactor::zero()
    }
}

/// The chain of a wallet address: receive (external) or change (internal).
#[derive(uniffi::Enum, PartialEq, Eq, Debug, Clone, Copy)]
pub enum Chain {
    /// Receive addresses (`/0/*`).
    External,
    /// Change addresses (`/1/*`).
    Internal,
}

impl From<lwk_wollet::Chain> for Chain {
    fn from(value: lwk_wollet::Chain) -> Self {
        match value {
            lwk_wollet::Chain::External => Chain::External,
            lwk_wollet::Chain::Internal => Chain::Internal,
        }
    }
}

/// A transaction from the wallet's point of view.
#[derive(uniffi::Object, Debug)]
pub struct WalletTx {
    inner: lwk_wollet::WalletTx,
}

impl From<lwk_wollet::WalletTx> for WalletTx {
    fn from(inner: lwk_wollet::WalletTx) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl WalletTx {
    /// The transaction id.
    pub fn txid(&self) -> Arc<Txid> {
        Arc::new(self.inner.txid.into())
    }

    /// A copy of the transaction.
    pub fn tx(&self) -> Arc<Transaction> {
        Arc::new(self.inner.tx.clone().into())
    }

    /// The confirmation height, or `None` while unconfirmed.
    pub fn height(&self) -> Option<u32> {
        self.inner.height
    }

    /// The block timestamp, or `None` while unconfirmed.
    pub fn timestamp(&self) -> Option<u32> {
        self.inner.timestamp
    }

    /// The net effect per asset on the wallet (negative when spent).
    pub fn balance(&self) -> HashMap<AssetId, i64> {
        self.inner
            .balance
            .iter()
            .map(|(asset, value)| ((*asset).into(), *value))
            .collect()
    }

    /// The fee in satoshi.
    pub fn fee(&self) -> u64 {
        self.inner.fee
    }

    /// The kind: "issuance", "reissuance", "burn", "redeposit", "incoming",
    /// "outgoing" or "unknown".
    pub fn type_(&self) -> String {
        self.inner.type_.clone()
    }

    /// One entry per input: the wallet output it spends, or `None` when foreign.
    ///
    /// lwk_wasm returned `OptionWalletTxOut` wrappers with `get()`.
    pub fn inputs(&self) -> Vec<Option<Arc<WalletTxOut>>> {
        wallet_tx_outs(&self.inner.inputs)
    }

    /// One entry per output: the wallet output, or `None` when foreign.
    pub fn outputs(&self) -> Vec<Option<Arc<WalletTxOut>>> {
        wallet_tx_outs(&self.inner.outputs)
    }
}

fn wallet_tx_outs(entries: &[Option<lwk_wollet::WalletTxOut>]) -> Vec<Option<Arc<WalletTxOut>>> {
    entries
        .iter()
        .map(|entry| entry.clone().map(|out| Arc::new(out.into())))
        .collect()
}

/// An unspent output a transaction can spend besides the coins LWK selects
/// itself: `TxBuilder::add_external_utxos` takes it.
#[derive(uniffi::Object, Debug)]
pub struct ExternalUtxo {
    pub(crate) inner: lwk_wollet::ExternalUtxo,
}

impl From<lwk_wollet::ExternalUtxo> for ExternalUtxo {
    fn from(inner: lwk_wollet::ExternalUtxo) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl ExternalUtxo {
    /// The outpoint.
    pub fn outpoint(&self) -> Arc<OutPoint> {
        Arc::new(OutPoint {
            inner: self.inner.outpoint,
        })
    }

    /// The asset, value and blinding factors.
    pub fn unblinded(&self) -> Arc<TxOutSecrets> {
        Arc::new(self.inner.unblinded.into())
    }
}

/// An output owned by the wallet.
#[derive(uniffi::Object, Debug)]
pub struct WalletTxOut {
    inner: lwk_wollet::WalletTxOut,
}

impl From<lwk_wollet::WalletTxOut> for WalletTxOut {
    fn from(inner: lwk_wollet::WalletTxOut) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl WalletTxOut {
    /// The outpoint.
    pub fn outpoint(&self) -> Arc<OutPoint> {
        Arc::new(OutPoint {
            inner: self.inner.outpoint,
        })
    }

    /// The script pubkey.
    pub fn script_pubkey(&self) -> Arc<Script> {
        Arc::new(self.inner.script_pubkey.clone().into())
    }

    /// The confirmation height, or `None` while unconfirmed.
    pub fn height(&self) -> Option<u32> {
        self.inner.height
    }

    /// The wallet address the output pays to.
    pub fn address(&self) -> Arc<Address> {
        Arc::new(self.inner.address.clone().into())
    }

    /// The unblinded asset, value and blinding factors.
    pub fn unblinded(&self) -> Arc<TxOutSecrets> {
        Arc::new(self.inner.unblinded.into())
    }

    /// The derivation index of the address.
    pub fn wildcard_index(&self) -> u32 {
        self.inner.wildcard_index
    }

    /// The chain of the address.
    pub fn ext_int(&self) -> Chain {
        self.inner.ext_int.into()
    }

    /// Whether the output is spent.
    pub fn is_spent(&self) -> bool {
        self.inner.is_spent
    }
}

/// A block header.
#[derive(uniffi::Object, Debug)]
pub struct BlockHeader {
    inner: elements::BlockHeader,
}

impl From<elements::BlockHeader> for BlockHeader {
    fn from(inner: elements::BlockHeader) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl BlockHeader {
    /// The block hash, as hex.
    pub fn block_hash(&self) -> String {
        self.inner.block_hash().to_string()
    }

    /// The block height.
    pub fn height(&self) -> u32 {
        self.inner.height
    }

    /// The block timestamp.
    pub fn time(&self) -> u32 {
        self.inner.time
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ADDRESS: &str = "tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z58hd7zrsg9qn";
    const MAINNET_ADDRESS: &str = "lq1qqduq2l8maf4580wle4hevmk62xqqw3quckshkt2rex3ylw83824y4g96xl0uugdz4qks5v7w4pdpvztyy5kw7r7e56jcwm0p0";

    #[test]
    fn address_parse_checks_network() {
        let testnet = Network::testnet();
        let mainnet = Network::mainnet();

        let address = Address::parse(ADDRESS, &testnet).unwrap();
        assert_eq!(address.to_string(), ADDRESS);
        assert!(address.is_blinded());
        assert!(!address.is_mainnet());
        assert!(Address::parse(ADDRESS, &mainnet).is_err());
        assert!(Address::parse(ADDRESS, &Network::regtest_default()).is_ok());
        assert!(Address::parse(MAINNET_ADDRESS, &mainnet).unwrap().is_mainnet());
        assert!(Address::parse(MAINNET_ADDRESS, &testnet).is_err());

        let unconfidential = address.to_unconfidential();
        assert_eq!(
            unconfidential.to_string(),
            "tex1q6rz28mcfaxtmd6v789l9rrlrusdprr9p634wu8"
        );
        // parse() wants a blinded address, new() takes any.
        assert!(Address::parse(&unconfidential.to_string(), &testnet).is_err());
        assert!(!Address::new(&unconfidential.to_string()).unwrap().is_blinded());
        assert!(Address::new("not an address").is_err());
        assert_eq!(
            address.script_pubkey().to_string(),
            unconfidential.script_pubkey().to_string()
        );
    }

    #[test]
    fn script_and_outpoint() {
        let script = Script::new("0014d0c4a3ef09e997b6e99e397e518fe3e41a118ca1").unwrap();
        assert_eq!(script.bytes().len(), 22);
        assert_eq!(
            script.to_string(),
            "0014d0c4a3ef09e997b6e99e397e518fe3e41a118ca1"
        );

        let txid = "0000000000000000000000000000000000000000000000000000000000000001";
        let outpoint = OutPoint::new(&format!("{txid}:3")).unwrap();
        assert_eq!(outpoint.txid().to_string(), txid);
        assert_eq!(outpoint.vout(), 3);
        assert_eq!(outpoint.to_string(), format!("[elements]{txid}:3"));
        assert!(OutPoint::new("nope").is_err());
    }

    #[test]
    fn tx_out_secrets() {
        let asset: AssetId = "0000460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
            .parse()
            .unwrap();
        let explicit = TxOutSecrets::from_explicit(asset, 1000);
        assert!(explicit.is_explicit());
        assert_eq!(explicit.value(), 1000);
        assert_eq!(explicit.asset(), asset);

        let abf = AssetBlindingFactor::from_string(
            "0000460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a471",
        )
        .unwrap();
        let vbf = ValueBlindingFactor::from_string(
            "0000460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a472",
        )
        .unwrap();
        let blinded = TxOutSecrets::new(asset, &abf, 1000, &vbf);
        assert!(!blinded.is_explicit());
        assert_eq!(*blinded.asset_blinding_factor(), *abf);
        assert_eq!(*blinded.value_blinding_factor(), *vbf);
    }

    /// Unblinds a regtest transaction paying the abandon wallet, the way the
    /// extension's walletUnblinder does: SLIP77 key = HMAC-SHA256(master key, spk).
    #[test]
    fn unblind_with_slip77_key() {
        use elements::bitcoin::hashes::{Hash, HashEngine, Hmac, HmacEngine, sha256};

        let master =
            elements::hex::decode_to_vec("9c8e4f05c7711a98c838be228bcb84924d4570ca53f35fa1c793e58841d47023")
                .unwrap();
        let tx = Transaction::from_string(include_str!(
            "../../../../vendor/lwk/lwk_bindings/tests/test_data/tx.hex"
        ))
        .unwrap();
        let mut unblinded = 0;
        for output in tx.outputs() {
            if output.is_fee() {
                assert!(!output.is_partially_blinded());
                assert_eq!(output.value(), Some(250));
                continue;
            }
            assert!(output.is_partially_blinded());
            let mut engine = HmacEngine::<sha256::Hash>::new(&master);
            engine.input(&output.script_pubkey().bytes());
            let key = Hmac::<sha256::Hash>::from_engine(engine).to_byte_array();
            let secrets = output.unblind(&SecretKey::from_bytes(&key).unwrap()).unwrap();
            assert_eq!(secrets.asset(), Network::regtest_default().policy_asset());
            assert!(!secrets.is_explicit());
            unblinded += 1;
        }
        assert!(unblinded > 0);
        assert!(SecretKey::from_bytes(&[0; 32]).is_err());
    }
}
