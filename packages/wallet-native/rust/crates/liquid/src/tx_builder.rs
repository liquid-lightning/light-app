// Adapted from LWK's lwk_bindings and lwk_wasm (MIT OR BSD-2-Clause).

use std::sync::{Arc, Mutex};

use lwk_wollet::UnvalidatedRecipient;

use super::{Address, AssetId, ExternalUtxo, LwkError, Network, OutPoint, Pset, Wollet};
use wallet_native_runtime as runtime;

/// Builds a wallet transaction (coin selection, change, fee) as a PSET.
///
/// Like lwk_wasm, every method consumes the builder and returns the next one;
/// using a consumed builder fails with `LwkError.ObjectConsumed`. A failing
/// method consumes the builder too.
#[derive(uniffi::Object, Debug)]
pub struct TxBuilder {
    inner: Mutex<Option<lwk_wollet::TxBuilder>>,
}

impl TxBuilder {
    fn wrap(inner: lwk_wollet::TxBuilder) -> Arc<Self> {
        Arc::new(Self {
            inner: Mutex::new(Some(inner)),
        })
    }

    fn take(&self) -> Result<lwk_wollet::TxBuilder, LwkError> {
        self.inner.lock()?.take().ok_or(LwkError::ObjectConsumed)
    }

    fn next(
        &self,
        step: impl FnOnce(lwk_wollet::TxBuilder) -> Result<lwk_wollet::TxBuilder, lwk_wollet::Error>,
    ) -> Result<Arc<Self>, LwkError> {
        Ok(Self::wrap(step(self.take()?)?))
    }
}

#[uniffi::export]
impl TxBuilder {
    /// Starts a transaction on `network`.
    #[uniffi::constructor]
    pub fn new(network: &Network) -> Arc<Self> {
        Self::wrap(lwk_wollet::TxBuilder::new(network.into()))
    }

    /// Sets the fee rate in sat/kvB (1 sat/vB = 1000); `None` keeps LWK's default.
    pub fn fee_rate(&self, rate: Option<f32>) -> Result<Arc<Self>, LwkError> {
        let rate = rate
            .map(|rate| {
                lwk_wollet::FeeRate::from_sat_kvb(rate).ok_or_else(|| {
                    LwkError::generic(format!(
                        "Invalid fee rate {rate} sats/kvb, it must be finite and greater than 0"
                    ))
                })
            })
            .transpose()?;
        self.next(|builder| Ok(builder.fee_rate(rate)))
    }

    /// Spends every one of `utxos`, whatever the recipients need; what is left
    /// of their assets comes back as change.
    pub fn add_external_utxos(
        &self,
        utxos: Vec<Arc<ExternalUtxo>>,
    ) -> Result<Arc<Self>, LwkError> {
        let utxos = utxos.iter().map(|utxo| utxo.inner.clone()).collect();
        self.next(|builder| builder.add_external_utxos(utxos))
    }

    /// Spends exactly these confidential outputs of the wallet, instead of the
    /// ones LWK selects.
    pub fn set_wallet_utxos(&self, outpoints: Vec<Arc<OutPoint>>) -> Result<Arc<Self>, LwkError> {
        let outpoints = outpoints.iter().map(|outpoint| outpoint.inner).collect();
        self.next(|builder| Ok(builder.set_wallet_utxos(outpoints)))
    }

    /// Burns `satoshi` of `asset`.
    pub fn add_burn(&self, satoshi: u64, asset: AssetId) -> Result<Arc<Self>, LwkError> {
        self.next(|builder| builder.add_burn(satoshi, asset.into()))
    }

    /// Spends every confidential L-BTC output of the wallet.
    pub fn drain_lbtc_wallet(&self) -> Result<Arc<Self>, LwkError> {
        self.next(|builder| Ok(builder.drain_lbtc_wallet()))
    }

    /// Sends the drained L-BTC (minus fee) to `address`.
    pub fn drain_lbtc_to(&self, address: &Address) -> Result<Arc<Self>, LwkError> {
        self.next(|builder| builder.drain_lbtc_to(&address.inner))
    }

    /// Sends the drained L-BTC (minus fee) to `address` as an explicit output.
    pub fn drain_lbtc_to_explicit(&self, address: &Address) -> Result<Arc<Self>, LwkError> {
        self.next(|builder| builder.drain_lbtc_to_explicit(&address.inner))
    }

    /// Pays `satoshi` L-BTC to a confidential `address` of the builder's network.
    pub fn add_lbtc_recipient(&self, address: &Address, satoshi: u64) -> Result<Arc<Self>, LwkError> {
        let recipient = UnvalidatedRecipient::lbtc(address.to_string(), satoshi);
        self.next(|builder| builder.add_unvalidated_recipient(&recipient))
    }

    /// Pays `satoshi` of `asset` to a confidential `address` of the builder's network.
    pub fn add_recipient(
        &self,
        address: &Address,
        satoshi: u64,
        asset: AssetId,
    ) -> Result<Arc<Self>, LwkError> {
        let recipient = UnvalidatedRecipient {
            satoshi,
            address: address.to_string(),
            asset: asset.to_string(),
        };
        self.next(|builder| builder.add_unvalidated_recipient(&recipient))
    }

    /// Pays `satoshi` of `asset` to `address` as an explicit (unblinded) output.
    pub fn add_explicit_recipient(
        &self,
        address: &Address,
        satoshi: u64,
        asset: AssetId,
    ) -> Result<Arc<Self>, LwkError> {
        self.next(|builder| builder.add_explicit_recipient(&address.inner, satoshi, asset.into()))
    }

    /// Selects confidential coins from `wollet`, adds change and fee, and returns
    /// the unsigned, blinded PSET. Consumes the builder.
    ///
    /// Fails with `LwkError::InsufficientFunds` when the wallet cannot pay the
    /// recipients and the fee.
    pub async fn finish(&self, wollet: &Wollet) -> Result<Arc<Pset>, LwkError> {
        let builder = self.take()?;
        let state = wollet.state()?;
        runtime::blocking(move || Ok(Arc::new(builder.finish(&state)?.into()))).await
    }
}

#[cfg(test)]
mod tests {
    use super::super::signer::tests::{block_on, testnet_signer};
    use super::*;

    #[test]
    fn empty_wollet_cannot_pay() {
        let descriptor = testnet_signer().wpkh_slip77_descriptor(0).unwrap();
        let network = Network::testnet();
        let wollet = Wollet::new(&network, &descriptor).unwrap();
        let address = wollet.address(Some(1)).unwrap().address();

        let builder = TxBuilder::new(&network)
            .fee_rate(Some(100.0))
            .unwrap()
            .add_lbtc_recipient(&address, 1_000)
            .unwrap();
        let error = block_on(builder.finish(&wollet)).unwrap_err();
        assert!(
            matches!(
                &error,
                LwkError::InsufficientFunds { missing_sats, asset_id }
                    if *missing_sats > 0 && asset_id.to_string() == network.policy_asset().to_string()
            ),
            "{error}"
        );
        assert!(matches!(
            builder.drain_lbtc_wallet(),
            Err(LwkError::ObjectConsumed)
        ));

        assert!(TxBuilder::new(&network).fee_rate(Some(-1.0)).is_err());
        let mainnet_address = Address::new(
            "lq1qqduq2l8maf4580wle4hevmk62xqqw3quckshkt2rex3ylw83824y4g96xl0uugdz4qks5v7w4pdpvztyy5kw7r7e56jcwm0p0",
        )
        .unwrap();
        assert!(TxBuilder::new(&network)
            .add_lbtc_recipient(&mainnet_address, 1_000)
            .is_err());
    }
}
