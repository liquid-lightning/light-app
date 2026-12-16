// Adapted from Simplex's smplx-wasm crate (MIT).
use smplx_sdk::transaction::IssuanceDetails as SdkIssuanceDetails;

/// Asset issuance details.
#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct SmplxIssuanceDetails {
    /// The asset this issuance creates.
    pub asset_id: String,
    /// The asset entropy both IDs derive from, which a later reissuance needs. It is hex with its
    /// bytes reversed, the order Elements prints it in.
    pub asset_entropy: String,
    /// The reissuance token this issuance creates, which a later reissuance must spend.
    pub inflation_asset_id: String,
}

impl From<&SdkIssuanceDetails> for SmplxIssuanceDetails {
    fn from(details: &SdkIssuanceDetails) -> Self {
        Self {
            asset_id: details.asset_id.to_string(),
            asset_entropy: details.asset_entropy.to_string(),
            inflation_asset_id: details.inflation_asset_id.to_string(),
        }
    }
}
