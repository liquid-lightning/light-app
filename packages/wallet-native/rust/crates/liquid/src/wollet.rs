// Adapted from LWK's lwk_bindings (MIT OR BSD-2-Clause).

use std::collections::HashMap;
use std::fmt::{self, Display};
use std::str::FromStr;
use std::sync::{Arc, Mutex};

use super::{
    Address, AssetId, DerivationPath, ExternalUtxo, LwkError, Network, Pset, PsetDetails,
    Transaction, WalletTx, WalletTxOut,
};
use wallet_native_runtime as runtime;

/// A confidential (CT) output descriptor defining a watch-only wallet.
#[derive(uniffi::Object, Debug)]
#[uniffi::export(Display)]
pub struct WolletDescriptor {
    inner: lwk_wollet::WolletDescriptor,
}

impl Display for WolletDescriptor {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.inner)
    }
}

#[uniffi::export]
impl WolletDescriptor {
    /// Parses a CT descriptor, like `ct(slip77(...),elwpkh(...))#checksum`.
    #[uniffi::constructor]
    pub fn new(descriptor: &str) -> Result<Arc<Self>, LwkError> {
        let inner = lwk_wollet::WolletDescriptor::from_str(descriptor)?;
        Ok(Arc::new(Self { inner }))
    }

    /// Whether the descriptor's keys are mainnet keys.
    pub fn is_mainnet(&self) -> bool {
        self.inner.is_mainnet()
    }
}

/// The blockchain tip a wollet knows from its last applied update.
#[derive(uniffi::Object)]
pub struct Tip {
    inner: lwk_wollet::Tip,
}

#[uniffi::export]
impl Tip {
    /// The tip height.
    pub fn height(&self) -> u32 {
        self.inner.height()
    }

    /// The tip block hash, as hex.
    pub fn hash(&self) -> String {
        self.inner.hash().to_string()
    }

    /// The tip block timestamp, when known.
    pub fn timestamp(&self) -> Option<u32> {
        self.inner.timestamp()
    }
}

/// Blockchain data for a wollet, returned by a scan and applied with
/// `Wollet::apply_update`.
#[derive(uniffi::Object, Debug)]
pub struct Update {
    pub(crate) inner: lwk_wollet::Update,
}

#[uniffi::export]
impl Update {
    /// Deserializes an update produced by `serialize()`.
    #[uniffi::constructor]
    pub fn new(bytes: &[u8]) -> Result<Arc<Self>, LwkError> {
        let inner = lwk_wollet::Update::deserialize(bytes)?;
        Ok(Arc::new(Self { inner }))
    }

    /// Serializes the update, for example to hand it between threads or store it.
    pub fn serialize(&self) -> Result<Vec<u8>, LwkError> {
        Ok(self.inner.serialize()?)
    }
}

/// An address of a wollet with its derivation index.
#[derive(uniffi::Object, Debug)]
pub struct AddressResult {
    inner: lwk_wollet::AddressResult,
}

#[uniffi::export]
impl AddressResult {
    /// The confidential address.
    pub fn address(&self) -> Arc<Address> {
        Arc::new(self.inner.address().clone().into())
    }

    /// The derivation index (the last step of the derivation path).
    pub fn index(&self) -> u32 {
        self.inner.index()
    }

    /// The full derivation path from the master key, when the descriptor's key
    /// has an origin.
    pub fn derivation_path(&self) -> Option<Arc<DerivationPath>> {
        self.inner
            .derivation_path()
            .map(|path| Arc::new(path.clone().into()))
    }
}

/// A watch-only wallet over a CT descriptor, kept in memory.
///
/// Reads run against the current state. A pending `full_scan`, `TxBuilder::finish`,
/// `finalize`, `pset_details` or `add_details` shares the state while it runs, so
/// `apply_update` / `apply_transaction` fail with `LwkError.WolletBusy` until it
/// completes (lwk_wasm threw "recursive use of an object" in the same situation).
#[derive(uniffi::Object)]
pub struct Wollet {
    /// The state, shared read-only with pending async work and replaced in place
    /// by updates once no work holds it.
    inner: Mutex<Arc<lwk_wollet::Wollet>>,
}

impl Wollet {
    /// The current state, for work that runs off the calling thread.
    pub(crate) fn state(&self) -> Result<Arc<lwk_wollet::Wollet>, LwkError> {
        Ok(Arc::clone(&*self.inner.lock()?))
    }

    fn update<T>(
        &self,
        change: impl FnOnce(&mut lwk_wollet::Wollet) -> Result<T, lwk_wollet::Error>,
    ) -> Result<T, LwkError> {
        let mut state = self.inner.lock()?;
        let wollet = Arc::get_mut(&mut state).ok_or(LwkError::WolletBusy)?;
        Ok(change(wollet)?)
    }

    fn read<T>(
        &self,
        read: impl FnOnce(&lwk_wollet::Wollet) -> Result<T, LwkError>,
    ) -> Result<T, LwkError> {
        let state = self.inner.lock()?;
        read(&state)
    }

    /// Runs `work` on the blocking pool against the current state.
    async fn off_thread<T, F>(&self, work: F) -> Result<T, LwkError>
    where
        F: FnOnce(&lwk_wollet::Wollet) -> Result<T, LwkError> + Send + 'static,
        T: Send + 'static,
    {
        let state = self.state()?;
        runtime::blocking(move || work(&state)).await
    }
}

#[uniffi::export]
impl Wollet {
    /// Creates an empty in-memory wollet for `descriptor` on `network`.
    #[uniffi::constructor]
    pub fn new(network: &Network, descriptor: &WolletDescriptor) -> Result<Arc<Self>, LwkError> {
        let inner =
            lwk_wollet::WolletBuilder::new(network.into(), descriptor.inner.clone()).build()?;
        Ok(Arc::new(Self {
            inner: Mutex::new(Arc::new(inner)),
        }))
    }

    /// The ELIP152 deterministic wallet identifier.
    pub fn dwid(&self) -> Result<String, LwkError> {
        self.read(|wollet| Ok(wollet.wollet_descriptor().dwid(wollet.network())?))
    }

    /// The receive address at `index`, or the first unused one when `None`.
    pub fn address(&self, index: Option<u32>) -> Result<Arc<AddressResult>, LwkError> {
        self.read(|wollet| {
            Ok(Arc::new(AddressResult {
                inner: wollet.address(index)?,
            }))
        })
    }

    /// The change address at `index`, or the first unused one when `None`.
    pub fn change(&self, index: Option<u32>) -> Result<Arc<AddressResult>, LwkError> {
        self.read(|wollet| {
            Ok(Arc::new(AddressResult {
                inner: wollet.change(index)?,
            }))
        })
    }

    /// The tip of the last applied update (height 0 before any update).
    pub fn tip(&self) -> Result<Arc<Tip>, LwkError> {
        self.read(|wollet| Ok(Arc::new(Tip { inner: wollet.tip() })))
    }

    /// Applies a scan result. Fails with `UpdateOnDifferentStatus` when the wollet
    /// changed since the scan started, and with `WolletBusy` while async work on
    /// this wollet is pending.
    pub fn apply_update(&self, update: &Update) -> Result<(), LwkError> {
        self.update(|wollet| wollet.apply_update(update.inner.clone()))
    }

    /// Adds a transaction (for example one just broadcast) to the wollet state
    /// until a scan confirms or drops it.
    pub fn apply_transaction(&self, tx: &Transaction) -> Result<(), LwkError> {
        self.update(|wollet| wollet.apply_transaction(tx.inner.clone()).map(drop))
    }

    /// The confidential balance per asset (hex asset id to satoshi); explicit
    /// coins are in `explicit_utxos`.
    pub fn balance(&self) -> Result<HashMap<AssetId, u64>, LwkError> {
        self.read(|wollet| {
            Ok(wollet
                .balance()?
                .as_ref()
                .iter()
                .map(|(asset, value)| ((*asset).into(), *value))
                .collect())
        })
    }

    /// The wallet transactions: unconfirmed first, then by height descending.
    pub fn transactions(&self) -> Result<Vec<Arc<WalletTx>>, LwkError> {
        self.read(|wollet| {
            Ok(wollet
                .transactions()?
                .into_iter()
                .map(|tx| Arc::new(tx.into()))
                .collect())
        })
    }

    /// The unspent outputs of the wallet that are explicit (unblinded). LWK
    /// leaves them out of `utxos`, `balance` and its own coin selection; a
    /// transaction spends them through `TxBuilder::add_external_utxos`.
    pub fn explicit_utxos(&self) -> Result<Vec<Arc<ExternalUtxo>>, LwkError> {
        self.read(|wollet| {
            Ok(wollet
                .explicit_utxos()?
                .into_iter()
                .map(|utxo| Arc::new(utxo.into()))
                .collect())
        })
    }

    /// The unspent confidential outputs of the wallet.
    pub fn utxos(&self) -> Result<Vec<Arc<WalletTxOut>>, LwkError> {
        self.read(|wollet| {
            Ok(wollet
                .utxos()?
                .into_iter()
                .map(|utxo| Arc::new(utxo.into()))
                .collect())
        })
    }

    /// The PSET's effect on this wallet: net balance, fees, recipients, issuances.
    pub async fn pset_details(&self, pset: &Pset) -> Result<Arc<PsetDetails>, LwkError> {
        let pset = pset.inner.clone();
        self.off_thread(move |wollet| Ok(Arc::new(wollet.get_details(&pset)?.into())))
            .await
    }

    /// Returns a copy of `pset` with this wallet's key origins and scripts added
    /// to the inputs and outputs it owns.
    ///
    /// lwk_wasm's `pset.addDetails(wollet)` changed the PSET in place.
    pub async fn add_details(&self, pset: &Pset) -> Result<Arc<Pset>, LwkError> {
        let mut pset = pset.inner.clone();
        self.off_thread(move |wollet| {
            wollet.add_details(&mut pset)?;
            Ok(Arc::new(pset.into()))
        })
        .await
    }

    /// Finalizes the inputs of `pset` this wallet can satisfy, returning the
    /// finalized copy.
    pub async fn finalize(&self, pset: &Pset) -> Result<Arc<Pset>, LwkError> {
        let mut pset = pset.inner.clone();
        self.off_thread(move |wollet| {
            wollet.finalize(&mut pset)?;
            Ok(Arc::new(pset.into()))
        })
        .await
    }
}

#[cfg(test)]
mod tests {
    use super::super::signer::tests::testnet_signer;
    use super::*;

    #[test]
    fn abandon_testnet_wollet() {
        let signer = testnet_signer();
        let descriptor = signer.wpkh_slip77_descriptor(0).unwrap();
        assert!(!descriptor.is_mainnet());
        let wollet = Wollet::new(&Network::testnet(), &descriptor).unwrap();

        let first = wollet.address(Some(0)).unwrap();
        assert_eq!(first.index(), 0);
        assert_eq!(
            first.address().to_string(),
            "tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z58hd7zrsg9qn"
        );
        assert_eq!(
            first.derivation_path().unwrap().to_string(),
            "84'/1'/0'/0/0"
        );
        assert_eq!(
            wollet.address(None).unwrap().address().to_string(),
            first.address().to_string()
        );
        assert_eq!(
            first.address().script_pubkey().to_string(),
            "0014d0c4a3ef09e997b6e99e397e518fe3e41a118ca1"
        );
        assert_eq!(wollet.change(Some(0)).unwrap().index(), 0);
        assert_eq!(wollet.tip().unwrap().height(), 0);
        // LWK always lists the policy asset, here with nothing in it.
        assert!(wollet.balance().unwrap().values().all(|sats| *sats == 0));
        assert!(wollet.transactions().unwrap().is_empty());
        assert!(wollet.utxos().unwrap().is_empty());
        assert!(wollet.explicit_utxos().unwrap().is_empty());
        assert!(!wollet.dwid().unwrap().is_empty());
    }

    #[test]
    fn wollet_busy_while_state_is_shared() {
        let descriptor = testnet_signer().wpkh_slip77_descriptor(0).unwrap();
        let wollet = Wollet::new(&Network::testnet(), &descriptor).unwrap();
        let tx = Transaction::from_string(include_str!(
            "../../../../vendor/lwk/lwk_jade/test_data/pset_to_be_signed_transaction.hex"
        ))
        .unwrap();

        let pending = wollet.state().unwrap();
        assert!(matches!(
            wollet.apply_transaction(&tx),
            Err(LwkError::WolletBusy)
        ));
        drop(pending);
        // Not busy any more; the transaction is foreign so LWK accepts it as a no-op.
        assert!(!matches!(
            wollet.apply_transaction(&tx),
            Err(LwkError::WolletBusy)
        ));
    }
}
