// Adapted from LWK's lwk_bindings (MIT OR BSD-2-Clause).

use std::fmt::{self, Display};
use std::sync::Arc;

use super::{AssetId, LwkError};

/// The network of the Elements blockchain: Liquid, Liquid testnet or a regtest.
#[derive(uniffi::Object, PartialEq, Eq, Hash, Debug, Clone, Copy)]
#[uniffi::export(Display, Eq, Hash)]
pub struct Network {
    pub(crate) inner: lwk_common::Network,
}

impl Display for Network {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match &self.inner {
            lwk_common::Network::Liquid => write!(f, "Liquid"),
            lwk_common::Network::TestnetLiquid => write!(f, "LiquidTestnet"),
            lwk_common::Network::CustomElements(_) => write!(f, "{:?}", self.inner),
        }
    }
}

impl From<lwk_common::Network> for Network {
    fn from(inner: lwk_common::Network) -> Self {
        Self { inner }
    }
}

impl From<&Network> for lwk_common::Network {
    fn from(value: &Network) -> Self {
        value.inner
    }
}

#[uniffi::export]
impl Network {
    /// The Liquid mainnet.
    #[uniffi::constructor]
    pub fn mainnet() -> Arc<Self> {
        Arc::new(lwk_common::Network::Liquid.into())
    }

    /// The Liquid testnet.
    #[uniffi::constructor]
    pub fn testnet() -> Arc<Self> {
        Arc::new(lwk_common::Network::TestnetLiquid.into())
    }

    /// A regtest network whose policy asset is `policy_asset`.
    #[uniffi::constructor]
    pub fn regtest(policy_asset: AssetId) -> Result<Arc<Self>, LwkError> {
        let params = lwk_common::ElementsParamsBuilder::new()
            .with_policy_asset(policy_asset.into())
            .build()
            .map_err(LwkError::debug)?;
        Ok(Arc::new(lwk_common::Network::CustomElements(params).into()))
    }

    /// The default regtest network, with LWK's default regtest policy asset.
    #[uniffi::constructor]
    pub fn regtest_default() -> Arc<Self> {
        Arc::new(lwk_common::Network::default_regtest().into())
    }

    /// Whether this is the Liquid mainnet.
    pub fn is_mainnet(&self) -> bool {
        matches!(self.inner, lwk_common::Network::Liquid)
    }

    /// Whether this is the Liquid testnet.
    pub fn is_testnet(&self) -> bool {
        matches!(self.inner, lwk_common::Network::TestnetLiquid)
    }

    /// Whether this is a regtest network.
    pub fn is_regtest(&self) -> bool {
        matches!(self.inner, lwk_common::Network::CustomElements(_))
    }

    /// The policy asset of this network (L-BTC on mainnet).
    pub fn policy_asset(&self) -> AssetId {
        (*self.inner.policy_asset()).into()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn network_kinds() {
        let mainnet = Network::mainnet();
        let testnet = Network::testnet();
        let regtest = Network::regtest_default();
        assert!(mainnet.is_mainnet() && !mainnet.is_testnet() && !mainnet.is_regtest());
        assert!(testnet.is_testnet() && !testnet.is_mainnet() && !testnet.is_regtest());
        assert!(regtest.is_regtest() && !regtest.is_mainnet() && !regtest.is_testnet());
        assert_eq!(
            mainnet.policy_asset().to_string(),
            "6f0279e9ed041c3d710a9f57d0c02928416460c4b722ae3457a11eec381c526d"
        );
        let custom = Network::regtest(regtest.policy_asset()).unwrap();
        assert_eq!(custom.policy_asset(), regtest.policy_asset());
    }
}
