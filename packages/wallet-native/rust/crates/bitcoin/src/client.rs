use std::collections::HashMap;
use std::sync::Arc;

use bdk_esplora::EsploraAsyncExt;
use bdk_esplora::esplora_client::{self, AsyncClient};
use bdk_wallet::bitcoin::Transaction;
use bdk_wallet::bitcoin::consensus::encode::deserialize_hex;

use super::{BitcoinError, BitcoinWallet};
use wallet_native_runtime as runtime;

/// How many Esplora requests a scan runs at once.
const PARALLEL_REQUESTS: usize = 4;

/// Seconds before an Esplora request times out.
const TIMEOUT_SECONDS: u64 = 30;

/// A client of an Esplora HTTP API (async, rustls).
#[derive(uniffi::Object)]
pub struct BitcoinEsploraClient {
    client: AsyncClient,
}

impl BitcoinEsploraClient {
    /// Runs a request on the runtime with a copy of the client (a shared
    /// connection pool).
    async fn run<T, F, Fut>(&self, request: F) -> Result<T, BitcoinError>
    where
        F: FnOnce(AsyncClient) -> Fut,
        Fut: Future<Output = Result<T, BitcoinError>> + Send + 'static,
        T: Send + 'static,
    {
        runtime::spawn(request(self.client.clone())).await
    }
}

#[uniffi::export]
impl BitcoinEsploraClient {
    /// A client of the Esplora API at `url` (for example
    /// `https://mempool.space/signet/api`).
    #[uniffi::constructor]
    pub fn new(url: String) -> Result<Arc<Self>, BitcoinError> {
        let client = esplora_client::Builder::new(url.trim().trim_end_matches('/'))
            .timeout(TIMEOUT_SECONDS)
            .build_async()?;
        Ok(Arc::new(Self { client }))
    }

    /// Scans every keychain of `wallet` until `stop_gap` consecutive unused
    /// addresses, and applies the result to it (revealing the used
    /// addresses). Use it for a new or restored wallet; `sync` afterwards.
    pub async fn full_scan(
        &self,
        wallet: &BitcoinWallet,
        stop_gap: u32,
    ) -> Result<(), BitcoinError> {
        if stop_gap == 0 {
            return Err(BitcoinError::invalid_argument(
                "the stop gap must be at least 1",
            ));
        }
        let request = wallet.full_scan_request()?;
        let update = self
            .run(move |client| async move {
                Ok(client
                    .full_scan(request, stop_gap as usize, PARALLEL_REQUESTS)
                    .await?)
            })
            .await?;
        wallet.apply_update(update)
    }

    /// Checks the revealed addresses, unconfirmed transactions and UTXOs of
    /// `wallet` and applies the result to it.
    pub async fn sync(&self, wallet: &BitcoinWallet) -> Result<(), BitcoinError> {
        let request = wallet.sync_request()?;
        let update = self
            .run(move |client| async move { Ok(client.sync(request, PARALLEL_REQUESTS).await?) })
            .await?;
        wallet.apply_update(update)
    }

    /// Broadcasts a signed transaction (hex) and returns its txid. A node
    /// rejection is `EsploraHttp` with the reason in `body`.
    pub async fn broadcast(&self, tx_hex: String) -> Result<String, BitcoinError> {
        let tx: Transaction =
            deserialize_hex(tx_hex.trim()).map_err(BitcoinError::invalid_transaction)?;
        let txid = tx.compute_txid().to_string();
        self.run(move |client| async move { Ok(client.broadcast(&tx).await?) })
            .await?;
        Ok(txid)
    }

    /// The server's fee estimates: confirmation target in blocks → sat/kvB
    /// (Esplora's sat/vB, rounded up).
    pub async fn fee_estimates(&self) -> Result<HashMap<u16, u64>, BitcoinError> {
        let estimates = self
            .run(|client| async move { Ok(client.get_fee_estimates().await?) })
            .await?;
        Ok(estimates
            .into_iter()
            .filter(|(_, sat_per_vb)| sat_per_vb.is_finite() && *sat_per_vb >= 0.0)
            .map(|(target, sat_per_vb)| (target, (sat_per_vb * 1000.0).ceil() as u64))
            .collect())
    }

    /// The height of the server's chain tip.
    pub async fn tip_height(&self) -> Result<u32, BitcoinError> {
        self.run(|client| async move { Ok(client.get_height().await?) })
            .await
    }

    /// The hash of the server's block 0 (from `/block-height/0`), which names
    /// the network.
    pub async fn genesis_hash(&self) -> Result<String, BitcoinError> {
        let hash = self
            .run(|client| async move { Ok(client.get_block_hash(0).await?) })
            .await?;
        Ok(hash.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::super::BitcoinNetwork;
    use super::super::signer::tests::{ABANDON, block_on, signer};
    use super::*;

    const SIGNET: &str = "https://mempool.space/signet/api";

    #[test]
    fn rejects_offline_errors() {
        let client = BitcoinEsploraClient::new("https://example.invalid/api/".to_owned()).unwrap();
        assert!(block_on(client.broadcast("00".to_owned())).is_err());
        let wallet = BitcoinWallet::new(
            signer(ABANDON, BitcoinNetwork::Signet, 0)
                .descriptors()
                .unwrap(),
            BitcoinNetwork::Signet,
        )
        .unwrap();
        assert!(matches!(
            block_on(client.full_scan(&wallet, 0)),
            Err(BitcoinError::InvalidArgument { .. })
        ));
    }

    /// Scans a fresh signet account and reads the server's chain data.
    #[test]
    #[ignore = "network: mempool.space signet"]
    fn signet_full_scan() {
        let client = BitcoinEsploraClient::new(SIGNET.to_owned()).unwrap();
        assert_eq!(
            block_on(client.genesis_hash()).unwrap(),
            "00000008819873e925422c1ff0f99f7cc9bbb232af63a077a480a3633bee1ef6"
        );
        let tip = block_on(client.tip_height()).unwrap();
        assert!(tip > 200_000);
        let estimates = block_on(client.fee_estimates()).unwrap();
        assert!(estimates.contains_key(&1));

        let wallet = BitcoinWallet::new(
            signer(ABANDON, BitcoinNetwork::Signet, 7_777)
                .descriptors()
                .unwrap(),
            BitcoinNetwork::Signet,
        )
        .unwrap();
        block_on(client.full_scan(&wallet, 5)).unwrap();
        assert!(wallet.tip_height().unwrap() >= tip);
        block_on(client.sync(&wallet)).unwrap();
        println!("{:?}", wallet.balance().unwrap());
    }
}
