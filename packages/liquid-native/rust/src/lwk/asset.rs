// Adapted from LWK's lwk_bindings (MIT OR BSD-2-Clause).

use std::fmt::{self, Display};
use std::str::FromStr;
use std::sync::Arc;

use elements::confidential;

use super::{LwkError, OutPoint};

/// A valid asset identifier, crossing the FFI as its 64-character hex string.
///
/// An invalid hex string passed where an `AssetId` is expected fails the call
/// with `LwkError.Generic` (or an internal error for calls that cannot fail).
#[derive(PartialEq, Eq, Debug, Hash, Clone, Copy, PartialOrd, Ord)]
pub struct AssetId {
    inner: elements::AssetId,
}

impl Display for AssetId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

impl FromStr for AssetId {
    type Err = LwkError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let inner = elements::AssetId::from_str(s)
            .map_err(|e| LwkError::generic(format!("Invalid asset id {s:?}: {e}")))?;
        Ok(Self { inner })
    }
}

impl From<elements::AssetId> for AssetId {
    fn from(inner: elements::AssetId) -> Self {
        Self { inner }
    }
}

impl AsRef<elements::AssetId> for AssetId {
    fn as_ref(&self) -> &elements::AssetId {
        &self.inner
    }
}

impl From<AssetId> for elements::AssetId {
    fn from(value: AssetId) -> Self {
        value.inner
    }
}

uniffi::custom_type!(AssetId, String, {
    try_lift: |val| Ok(val.parse::<AssetId>()?),
    lower: |obj| obj.inner.to_string(),
});

/// Parses and normalizes an asset identifier (64 hex characters).
///
/// Replaces lwk_wasm's `new AssetId(hex)` / `AssetId.fromString(hex)`.
#[uniffi::export]
pub fn asset_id_from_string(asset_id: &str) -> Result<AssetId, LwkError> {
    asset_id.parse()
}

/// Computes the asset id created by an issuance spending `outpoint` that commits
/// to `contract_hash`.
#[uniffi::export]
pub fn asset_id_from_issuance(outpoint: &OutPoint, contract_hash: &ContractHash) -> AssetId {
    let entropy = elements::AssetId::generate_asset_entropy(outpoint.inner, contract_hash.inner);
    elements::AssetId::from_entropy(entropy).into()
}

/// The hash of an asset contract, as committed in an issuance.
#[derive(uniffi::Object, PartialEq, Eq, Debug)]
#[uniffi::export(Display)]
pub struct ContractHash {
    inner: elements::ContractHash,
}

impl Display for ContractHash {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

#[uniffi::export]
impl ContractHash {
    /// Creates a contract hash from its hex string (displayed, byte-reversed order).
    #[uniffi::constructor]
    pub fn from_string(s: &str) -> Result<Arc<Self>, LwkError> {
        let inner = elements::ContractHash::from_str(s).map_err(LwkError::debug)?;
        Ok(Arc::new(Self { inner }))
    }

    /// Creates a contract hash from its 32 bytes, for example the SHA-256 of the
    /// canonical contract JSON.
    #[uniffi::constructor]
    pub fn from_bytes(bytes: &[u8]) -> Result<Arc<Self>, LwkError> {
        let inner = elements::ContractHash::from_byte_array(bytes.try_into()?);
        Ok(Arc::new(Self { inner }))
    }

    /// The 32 bytes of the hash.
    pub fn to_bytes(&self) -> Vec<u8> {
        self.inner.to_byte_array().to_vec()
    }
}

/// The blinding factor of an asset commitment.
#[derive(uniffi::Object, PartialEq, Eq, Debug)]
#[uniffi::export(Display)]
pub struct AssetBlindingFactor {
    pub(crate) inner: confidential::AssetBlindingFactor,
}

impl Display for AssetBlindingFactor {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

impl From<confidential::AssetBlindingFactor> for AssetBlindingFactor {
    fn from(inner: confidential::AssetBlindingFactor) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl AssetBlindingFactor {
    /// Parses the hex string returned by `toString()`.
    #[uniffi::constructor]
    pub fn from_string(s: &str) -> Result<Arc<Self>, LwkError> {
        let inner = confidential::AssetBlindingFactor::from_str(s).map_err(LwkError::debug)?;
        Ok(Arc::new(Self { inner }))
    }

    /// Creates a blinding factor from its 32 bytes.
    #[uniffi::constructor]
    pub fn from_bytes(bytes: &[u8]) -> Result<Arc<Self>, LwkError> {
        let inner = confidential::AssetBlindingFactor::from_slice(bytes)?;
        Ok(Arc::new(Self { inner }))
    }

    /// The zero blinding factor of an explicit (unblinded) asset.
    #[uniffi::constructor]
    pub fn zero() -> Arc<Self> {
        Arc::new(confidential::AssetBlindingFactor::zero().into())
    }

    /// The 32 bytes of the blinding factor.
    pub fn to_bytes(&self) -> Vec<u8> {
        self.inner.into_inner().as_ref().to_vec()
    }
}

/// The blinding factor of a value commitment.
#[derive(uniffi::Object, PartialEq, Eq, Debug)]
#[uniffi::export(Display)]
pub struct ValueBlindingFactor {
    pub(crate) inner: confidential::ValueBlindingFactor,
}

impl Display for ValueBlindingFactor {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

impl From<confidential::ValueBlindingFactor> for ValueBlindingFactor {
    fn from(inner: confidential::ValueBlindingFactor) -> Self {
        Self { inner }
    }
}

#[uniffi::export]
impl ValueBlindingFactor {
    /// Parses the hex string returned by `toString()`.
    #[uniffi::constructor]
    pub fn from_string(s: &str) -> Result<Arc<Self>, LwkError> {
        let inner = confidential::ValueBlindingFactor::from_str(s).map_err(LwkError::debug)?;
        Ok(Arc::new(Self { inner }))
    }

    /// Creates a blinding factor from its 32 bytes.
    #[uniffi::constructor]
    pub fn from_bytes(bytes: &[u8]) -> Result<Arc<Self>, LwkError> {
        let inner = confidential::ValueBlindingFactor::from_slice(bytes)?;
        Ok(Arc::new(Self { inner }))
    }

    /// The zero blinding factor of an explicit (unblinded) value.
    #[uniffi::constructor]
    pub fn zero() -> Arc<Self> {
        Arc::new(confidential::ValueBlindingFactor::zero().into())
    }

    /// The 32 bytes of the blinding factor.
    pub fn to_bytes(&self) -> Vec<u8> {
        self.inner.into_inner().as_ref().to_vec()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEX: &str = "0000460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470";

    #[test]
    fn asset_id_parse() {
        let id = asset_id_from_string(HEX).unwrap();
        assert_eq!(id.to_string(), HEX);
        assert!(asset_id_from_string("not hex").is_err());
        assert!(asset_id_from_string(&HEX[2..]).is_err());
    }

    #[test]
    fn blinding_factors_parse() {
        let abf = AssetBlindingFactor::from_string(HEX).unwrap();
        assert_eq!(abf.to_string(), HEX);
        let abf_back = AssetBlindingFactor::from_bytes(&abf.to_bytes()).unwrap();
        assert_eq!(abf_back, abf);
        assert_eq!(AssetBlindingFactor::zero().to_bytes(), vec![0; 32]);
        assert!(AssetBlindingFactor::from_string("zz").is_err());
        assert!(AssetBlindingFactor::from_bytes(&[0; 31]).is_err());

        let vbf = ValueBlindingFactor::from_string(HEX).unwrap();
        assert_eq!(vbf.to_string(), HEX);
        let vbf_back = ValueBlindingFactor::from_bytes(&vbf.to_bytes()).unwrap();
        assert_eq!(vbf_back, vbf);
        assert_eq!(ValueBlindingFactor::zero().to_bytes(), vec![0; 32]);
        assert!(ValueBlindingFactor::from_bytes(&[0; 33]).is_err());
    }

    /// A real Liquid testnet issuance (txid d41479844f8aa2182fa46392d41abf9626dee16ebb82156b105c1b47ff94a9f9),
    /// the vector lwk_bindings uses.
    #[test]
    fn asset_id_from_testnet_issuance() {
        let outpoint = OutPoint::new(
            "78b3e3232680f21f4be8c055a4fdb2edf4681bd6c0ae40edeca51331839106b4:1",
        )
        .unwrap();
        let contract_hash = ContractHash::from_string(
            "a92d0f0f0a090c09b7970ce43a12448f55c1cc00325a6a8547d57d69f52378ec",
        )
        .unwrap();
        let roundtrip = ContractHash::from_bytes(&contract_hash.to_bytes()).unwrap();
        assert_eq!(roundtrip, contract_hash);
        assert!(ContractHash::from_bytes(&[0; 31]).is_err());

        assert_eq!(
            asset_id_from_issuance(&outpoint, &contract_hash).to_string(),
            "ccafe2eceac041673d79234ef74b31dca811555284a84f526042dfe8114483b6"
        );
    }
}
