// Adapted from LWK's lwk_wasm and lwk_bindings (MIT OR BSD-2-Clause).

use std::sync::{Arc, Mutex, PoisonError};

use lwk_wollet::clients::asyncr;

use super::{BlockHeader, LwkError, Network, Transaction, Txid, Update, Wollet};
use wallet_native_runtime as runtime;

/// Checks a header the way reqwest's `HeaderMap` conversion will, because LWK's
/// client `build()` panics on an invalid one.
fn checked_header(key: &str, value: &str) -> Result<(String, String), LwkError> {
    let token = |c: char| c.is_ascii_alphanumeric() || "!#$%&'*+-.^_`|~".contains(c);
    if key.is_empty() || !key.chars().all(token) {
        return Err(LwkError::generic(format!("Invalid HTTP header name {key:?}")));
    }
    if !value.bytes().all(|b| b == b'\t' || (32..127).contains(&b)) {
        return Err(LwkError::generic(format!(
            "Invalid value for HTTP header {key:?}"
        )));
    }
    Ok((key.to_owned(), value.to_owned()))
}

fn checked_timeout(seconds: u32) -> Result<u8, LwkError> {
    u8::try_from(seconds).map_err(|_| {
        LwkError::generic(format!("Timeout must fit in 0..=255 seconds, got {seconds}"))
    })
}

/// An async LWK client kept between calls: its caches (such as the Waterfalls
/// server key) survive across scans. Each call works on a copy and stores it
/// back, so no lock is held while the request runs.
struct Kept<C> {
    client: Mutex<C>,
}

impl<C: Clone> Kept<C> {
    fn new(client: C) -> Self {
        Self {
            client: Mutex::new(client),
        }
    }

    fn checkout(&self) -> C {
        self.client
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    fn checkin(&self, client: C) {
        *self.client.lock().unwrap_or_else(PoisonError::into_inner) = client;
    }
}

/// Configures an `EsploraClient`. Each setter returns a new builder.
#[derive(uniffi::Object)]
pub struct EsploraClientBuilder {
    inner: asyncr::EsploraClientBuilder,
}

impl EsploraClientBuilder {
    fn with(
        &self,
        change: impl FnOnce(asyncr::EsploraClientBuilder) -> asyncr::EsploraClientBuilder,
    ) -> Arc<Self> {
        Arc::new(Self {
            inner: change(self.inner.clone()),
        })
    }
}

#[uniffi::export]
impl EsploraClientBuilder {
    /// Starts a client for the Esplora API at `url` (for example
    /// `https://blockstream.info/liquidtestnet/api`).
    #[uniffi::constructor]
    pub fn new(network: &Network, url: &str) -> Arc<Self> {
        Arc::new(Self {
            inner: asyncr::EsploraClientBuilder::new(url, network.into()),
        })
    }

    /// Sets how many requests run at once (default 1; 0 means 1).
    pub fn concurrency(&self, concurrency: u32) -> Arc<Self> {
        self.with(|builder| builder.concurrency(concurrency as usize))
    }

    /// Adds an HTTP header sent with every request.
    pub fn header(&self, key: &str, value: &str) -> Result<Arc<Self>, LwkError> {
        let (key, value) = checked_header(key, value)?;
        Ok(self.with(|builder| builder.header(key, value)))
    }

    /// Sets the per-request timeout in seconds (at most 255).
    pub fn timeout(&self, seconds: u32) -> Result<Arc<Self>, LwkError> {
        let seconds = checked_timeout(seconds)?;
        Ok(self.with(|builder| builder.timeout(seconds)))
    }

    /// Creates the client. The builder stays usable.
    pub fn build(&self) -> Result<Arc<EsploraClient>, LwkError> {
        let client = self.inner.clone().build()?;
        Ok(Arc::new(EsploraClient {
            inner: Kept::new(client),
        }))
    }
}

/// A client of the Esplora HTTP API.
#[derive(uniffi::Object)]
pub struct EsploraClient {
    inner: Kept<asyncr::EsploraClient>,
}

#[uniffi::export]
impl EsploraClient {
    /// Scans the blockchain for the wollet's scripts (stopping after 20 unused
    /// addresses) and returns the changes since the wollet's state, or `None`
    /// when nothing changed. Apply the result with `Wollet::apply_update`.
    pub async fn full_scan(&self, wollet: &Wollet) -> Result<Option<Arc<Update>>, LwkError> {
        let state = wollet.state()?;
        let mut client = self.inner.checkout();
        let (client, update) = runtime::spawn(async move {
            let update = client.full_scan(&state).await;
            (client, update)
        })
        .await;
        self.inner.checkin(client);
        Ok(update?.map(|inner| Arc::new(Update { inner })))
    }

    /// Broadcasts `tx` and returns its txid.
    pub async fn broadcast(&self, tx: &Transaction) -> Result<Arc<Txid>, LwkError> {
        let client = self.inner.checkout();
        let tx = tx.inner.clone();
        let txid = runtime::spawn(async move { client.broadcast(&tx).await }).await?;
        Ok(Arc::new(txid.into()))
    }

    /// The header of the server's chain tip.
    pub async fn tip(&self) -> Result<Arc<BlockHeader>, LwkError> {
        let mut client = self.inner.checkout();
        let (client, tip) = runtime::spawn(async move {
            let tip = client.tip().await;
            (client, tip)
        })
        .await;
        self.inner.checkin(client);
        Ok(Arc::new(tip?.into()))
    }
}

/// Configures a `WaterfallsClient`. Each setter returns a new builder.
#[derive(uniffi::Object)]
pub struct WaterfallsClientBuilder {
    inner: asyncr::WaterfallsClientBuilder,
}

impl WaterfallsClientBuilder {
    fn with(
        &self,
        change: impl FnOnce(asyncr::WaterfallsClientBuilder) -> asyncr::WaterfallsClientBuilder,
    ) -> Arc<Self> {
        Arc::new(Self {
            inner: change(self.inner.clone()),
        })
    }
}

#[uniffi::export]
impl WaterfallsClientBuilder {
    /// Starts a client for the Waterfalls API at `url` (for example
    /// `https://waterfalls.liquidwebwallet.org/liquidtestnet/api`).
    #[uniffi::constructor]
    pub fn new(network: &Network, url: &str) -> Arc<Self> {
        Arc::new(Self {
            inner: asyncr::WaterfallsClientBuilder::new(url, network.into()),
        })
    }

    /// Sets how many requests run at once (default 1; 0 means 1).
    pub fn concurrency(&self, concurrency: u32) -> Arc<Self> {
        self.with(|builder| builder.concurrency(concurrency as usize))
    }

    /// Adds an HTTP header sent with every request.
    pub fn header(&self, key: &str, value: &str) -> Result<Arc<Self>, LwkError> {
        let (key, value) = checked_header(key, value)?;
        Ok(self.with(|builder| builder.header(key, value)))
    }

    /// Sets the per-request timeout in seconds (at most 255).
    pub fn timeout(&self, seconds: u32) -> Result<Arc<Self>, LwkError> {
        let seconds = checked_timeout(seconds)?;
        Ok(self.with(|builder| builder.timeout(seconds)))
    }

    /// Whether the server returns only unspent outputs. A UTXO-only client can
    /// only scan UTXO-only wollets, which `Wollet::new` does not create.
    pub fn utxo_only(&self, utxo_only: bool) -> Arc<Self> {
        self.with(|builder| builder.utxo_only(utxo_only))
    }

    /// Creates the client. The builder stays usable.
    pub fn build(&self) -> Result<Arc<WaterfallsClient>, LwkError> {
        let client = self.inner.clone().build()?;
        Ok(Arc::new(WaterfallsClient {
            inner: Kept::new(client),
        }))
    }
}

/// A client of the Waterfalls HTTP API, which scans a whole descriptor per request.
#[derive(uniffi::Object)]
pub struct WaterfallsClient {
    inner: Kept<asyncr::WaterfallsClient>,
}

#[uniffi::export]
impl WaterfallsClient {
    /// Scans the blockchain for the wollet's scripts and returns the changes
    /// since the wollet's state, or `None` when nothing changed. Apply the result
    /// with `Wollet::apply_update`.
    pub async fn full_scan(&self, wollet: &Wollet) -> Result<Option<Arc<Update>>, LwkError> {
        let state = wollet.state()?;
        let mut client = self.inner.checkout();
        let (client, update) = runtime::spawn(async move {
            let update = client.full_scan(&state).await;
            (client, update)
        })
        .await;
        self.inner.checkin(client);
        Ok(update?.map(|inner| Arc::new(Update { inner })))
    }

    /// Broadcasts `tx` and returns its txid.
    pub async fn broadcast(&self, tx: &Transaction) -> Result<Arc<Txid>, LwkError> {
        let client = self.inner.checkout();
        let tx = tx.inner.clone();
        let txid = runtime::spawn(async move { client.broadcast(&tx).await }).await?;
        Ok(Arc::new(txid.into()))
    }

    /// The header of the server's chain tip.
    pub async fn tip(&self) -> Result<Arc<BlockHeader>, LwkError> {
        let mut client = self.inner.checkout();
        let (client, tip) = runtime::spawn(async move {
            let tip = client.tip().await;
            (client, tip)
        })
        .await;
        self.inner.checkin(client);
        Ok(Arc::new(tip?.into()))
    }
}

#[cfg(test)]
mod tests {
    use super::super::signer::tests::{block_on, testnet_signer};
    use super::*;

    #[test]
    fn builders_validate_offline() {
        let network = Network::testnet();
        let esplora = EsploraClientBuilder::new(&network, "https://example.invalid/api")
            .concurrency(2)
            .header("Cache-Control", "no-cache")
            .unwrap()
            .timeout(30)
            .unwrap();
        assert!(esplora.header("bad header", "x").is_err());
        assert!(esplora.header("X-Ok", "line\nbreak").is_err());
        assert!(esplora.timeout(256).is_err());
        assert!(esplora.build().is_ok());

        let waterfalls = WaterfallsClientBuilder::new(&network, "https://example.invalid/api")
            .utxo_only(true)
            .header("Authorization", "Bearer token")
            .unwrap();
        assert!(waterfalls.build().is_ok());
    }

    /// Scans the abandon wallet on Liquid testnet through Waterfalls.
    #[test]
    #[ignore = "network: Liquid testnet Waterfalls"]
    fn waterfalls_testnet_full_scan() {
        let network = Network::testnet();
        let wollet = Wollet::new(&network, &testnet_signer().wpkh_slip77_descriptor(0).unwrap())
            .unwrap();
        let client = WaterfallsClientBuilder::new(
            &network,
            "https://waterfalls.liquidwebwallet.org/liquidtestnet/api",
        )
        .utxo_only(false)
        .concurrency(2)
        .build()
        .unwrap();

        let tip = block_on(client.tip()).unwrap();
        assert!(tip.height() > 0);

        let update = block_on(client.full_scan(&wollet)).unwrap();
        let update = update.expect("a fresh wollet always gets at least the tip");
        let bytes = update.serialize().unwrap();
        let update = Update::new(&bytes).unwrap();
        wollet.apply_update(&update).unwrap();
        assert!(wollet.tip().unwrap().height() > 0);
        println!(
            "tip {} txs {} utxos {} balance {:?}",
            wollet.tip().unwrap().height(),
            wollet.transactions().unwrap().len(),
            wollet.utxos().unwrap().len(),
            wollet.balance().unwrap()
        );

        // A second scan right after finds nothing new, or only a newer tip.
        let again = block_on(client.full_scan(&wollet)).unwrap();
        if let Some(again) = again {
            wollet.apply_update(&again).unwrap();
        }
    }
}
