use std::str::FromStr;
use std::sync::{Arc, Mutex};

use bdk_wallet::bitcoin::consensus::encode::deserialize_hex;
use bdk_wallet::bitcoin::{Address, Amount, ScriptBuf, Transaction, TxOut, Txid};
use bdk_wallet::chain::spk_client::{FullScanRequest, SyncRequest};
use bdk_wallet::chain::{ChainPosition, Merge};
use bdk_wallet::descriptor::ExtendedDescriptor;
use bdk_wallet::error::LoadError;
use bdk_wallet::{ChangeSet, KeychainKind, Update, Wallet};

use super::network::{fee_rate, parse_address};
use super::signer::BitcoinDescriptors;
use super::{BitcoinError, BitcoinKeychain, BitcoinNetwork, BitcoinPsbt, SECP};
use wallet_native_runtime as runtime;

/// The wallet balance in sats.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinBalance {
    /// Confirmed and spendable.
    pub confirmed: u64,
    /// Unconfirmed outputs the wallet sent itself (change).
    pub trusted_pending: u64,
    /// Unconfirmed outputs received from others.
    pub untrusted_pending: u64,
    /// Coinbase outputs not yet mature.
    pub immature: u64,
    /// The sum of the above.
    pub total: u64,
}

/// An address of the wallet.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinAddressInfo {
    pub address: String,
    pub keychain: BitcoinKeychain,
    /// The derivation index in `keychain`.
    pub index: u32,
}

/// A transaction that spends from or pays to the wallet.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinTransaction {
    pub txid: String,
    /// Sats of the wallet's outputs it spends.
    pub sent: u64,
    /// Sats it pays to the wallet.
    pub received: u64,
    /// The fee, when every spent output is known to the wallet.
    pub fee: Option<u64>,
    pub confirmation_height: Option<u32>,
    /// The confirming block's timestamp (Unix seconds).
    pub confirmation_time: Option<u64>,
    /// When an unconfirmed transaction was last seen in the mempool (Unix
    /// seconds).
    pub last_seen: Option<u64>,
}

/// An unspent output of the wallet.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinUtxo {
    pub txid: String,
    pub vout: u32,
    /// Sats.
    pub value: u64,
    pub address: String,
    pub keychain: BitcoinKeychain,
    pub index: u32,
    pub confirmation_height: Option<u32>,
}

/// A payment of a send request.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinRecipient {
    pub address: String,
    /// Sats; ignored by a `send_all` request.
    pub amount: u64,
}

/// What `BitcoinWallet::build_send` builds.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinSendRequest {
    pub recipients: Vec<BitcoinRecipient>,
    pub fee_rate_sat_per_kvb: u64,
    /// Spend every UTXO to the single recipient, less the fee.
    pub send_all: bool,
}

/// An input of a PSBT, as seen by a wallet.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinPsbtInput {
    pub txid: String,
    pub vout: u32,
    /// The spent amount, from the PSBT or the wallet's transactions.
    pub amount: Option<u64>,
    /// Whether the spent output is the wallet's.
    pub is_mine: bool,
    /// The wallet keychain of the spent output.
    pub keychain: Option<BitcoinKeychain>,
}

/// An output of a PSBT, as seen by a wallet.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinPsbtOutput {
    /// The address, when the script has one (not for OP_RETURN).
    pub address: Option<String>,
    pub amount: u64,
    pub is_mine: bool,
    /// `Internal` for the wallet's change.
    pub keychain: Option<BitcoinKeychain>,
}

/// A PSBT's inputs, outputs and fee, for review.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinPsbtDetails {
    pub inputs: Vec<BitcoinPsbtInput>,
    pub outputs: Vec<BitcoinPsbtOutput>,
    /// The fee, when every input amount is known.
    pub fee: Option<u64>,
}

/// The wallet and the aggregate of every change it staged, which is what the
/// app persists.
struct State {
    wallet: Wallet,
    changeset: ChangeSet,
}

impl State {
    fn new(mut wallet: Wallet, mut changeset: ChangeSet) -> Self {
        if let Some(staged) = wallet.take_staged() {
            changeset.merge(staged);
        }
        Self { wallet, changeset }
    }

    fn stage(&mut self) {
        if let Some(staged) = self.wallet.take_staged() {
            self.changeset.merge(staged);
        }
    }
}

/// Parses a public descriptor; a descriptor with private keys is refused.
fn public_descriptor(text: &str) -> Result<ExtendedDescriptor, BitcoinError> {
    let (descriptor, keymap) =
        ExtendedDescriptor::parse_descriptor(&SECP, text).map_err(|error| {
            BitcoinError::InvalidDescriptor {
                msg: error.to_string(),
            }
        })?;
    if !keymap.is_empty() {
        return Err(BitcoinError::InvalidDescriptor {
            msg: "the descriptor holds private keys".to_owned(),
        });
    }
    Ok(descriptor)
}

fn txid(text: &str) -> Result<Txid, BitcoinError> {
    Txid::from_str(text.trim()).map_err(BitcoinError::invalid_transaction)
}

fn confirmation_height(
    position: &ChainPosition<bdk_wallet::chain::ConfirmationBlockTime>,
) -> Option<u32> {
    match position {
        ChainPosition::Confirmed { anchor, .. } => Some(anchor.block_id.height),
        ChainPosition::Unconfirmed { .. } => None,
    }
}

/// A watch-only BDK wallet over a BIP-84 account's public descriptors, kept in
/// memory and persisted by the app as `changeset_json()`.
///
/// Calls are serialized on an internal lock; `build_send` and
/// `build_fee_bump` run on the runtime's blocking pool, and scans hold the lock
/// only to build their request and apply their result.
#[derive(uniffi::Object)]
pub struct BitcoinWallet {
    network: BitcoinNetwork,
    state: Arc<Mutex<State>>,
}

impl BitcoinWallet {
    fn read<T>(&self, read: impl FnOnce(&Wallet) -> T) -> Result<T, BitcoinError> {
        Ok(read(&self.state.lock()?.wallet))
    }

    fn write<T>(
        &self,
        change: impl FnOnce(&mut Wallet) -> Result<T, BitcoinError>,
    ) -> Result<T, BitcoinError> {
        let mut state = self.state.lock()?;
        let result = change(&mut state.wallet);
        state.stage();
        result
    }

    /// Runs `change` on the blocking pool.
    async fn write_off_thread<T, F>(&self, change: F) -> Result<T, BitcoinError>
    where
        F: FnOnce(&mut Wallet) -> Result<T, BitcoinError> + Send + 'static,
        T: Send + 'static,
    {
        let state = Arc::clone(&self.state);
        runtime::blocking(move || {
            let mut state = state.lock()?;
            let result = change(&mut state.wallet);
            state.stage();
            result
        })
        .await
    }

    pub(crate) fn full_scan_request(&self) -> Result<FullScanRequest<KeychainKind>, BitcoinError> {
        self.read(|wallet| wallet.start_full_scan().build())
    }

    pub(crate) fn sync_request(&self) -> Result<SyncRequest<(KeychainKind, u32)>, BitcoinError> {
        self.read(|wallet| wallet.start_sync_with_revealed_spks().build())
    }

    pub(crate) fn apply_update(&self, update: impl Into<Update>) -> Result<(), BitcoinError> {
        self.write(|wallet| wallet.apply_update(update).map_err(BitcoinError::wallet))
    }

    fn address_info(&self, info: bdk_wallet::AddressInfo) -> BitcoinAddressInfo {
        BitcoinAddressInfo {
            address: info.address.to_string(),
            keychain: info.keychain.into(),
            index: info.index,
        }
    }

    fn address_of(&self, script: &ScriptBuf) -> Option<String> {
        Address::from_script(script, self.network.bdk())
            .ok()
            .map(|address| address.to_string())
    }
}

fn checked_index(index: u32) -> Result<u32, BitcoinError> {
    if index >= 1 << 31 {
        return Err(BitcoinError::invalid_argument(format!(
            "index {index} is not below 2^31"
        )));
    }
    Ok(index)
}

#[uniffi::export]
impl BitcoinWallet {
    /// Creates an empty wallet over `descriptors` (public, like
    /// `BitcoinSigner::descriptors()`) on `network`.
    #[uniffi::constructor]
    pub fn new(
        descriptors: BitcoinDescriptors,
        network: BitcoinNetwork,
    ) -> Result<Arc<Self>, BitcoinError> {
        let wallet = Wallet::create(
            public_descriptor(&descriptors.external)?,
            public_descriptor(&descriptors.internal)?,
        )
        .network(network.bdk())
        .create_wallet_no_persist()
        .map_err(|error| BitcoinError::InvalidDescriptor {
            msg: error.to_string(),
        })?;
        Ok(Arc::new(Self {
            network,
            state: Arc::new(Mutex::new(State::new(wallet, ChangeSet::default()))),
        }))
    }

    /// Recreates a wallet from the JSON `changeset_json()` returned.
    ///
    /// Fails with `Persistence` when the changeset does not parse, is empty, or
    /// was saved for other descriptors or another network.
    #[uniffi::constructor]
    pub fn load(
        changeset_json: String,
        descriptors: BitcoinDescriptors,
        network: BitcoinNetwork,
    ) -> Result<Arc<Self>, BitcoinError> {
        let changeset: ChangeSet =
            serde_json::from_str(&changeset_json).map_err(BitcoinError::persistence)?;
        let wallet = Wallet::load()
            .descriptor(
                KeychainKind::External,
                Some(public_descriptor(&descriptors.external)?),
            )
            .descriptor(
                KeychainKind::Internal,
                Some(public_descriptor(&descriptors.internal)?),
            )
            .check_network(network.bdk())
            .load_wallet_no_persist(changeset.clone())
            .map_err(|error| match error {
                LoadError::Descriptor(error) => BitcoinError::InvalidDescriptor {
                    msg: error.to_string(),
                },
                other => BitcoinError::persistence(other),
            })?
            .ok_or_else(|| BitcoinError::persistence("the changeset is empty"))?;
        Ok(Arc::new(Self {
            network,
            state: Arc::new(Mutex::new(State::new(wallet, changeset))),
        }))
    }

    /// Everything needed to `load` the wallet again, as JSON: descriptors,
    /// network, chain checkpoints, transactions and revealed indices. Holds no
    /// private data, but the full history: store it encrypted.
    pub fn changeset_json(&self) -> Result<String, BitcoinError> {
        let mut state = self.state.lock()?;
        state.stage();
        serde_json::to_string(&state.changeset).map_err(BitcoinError::persistence)
    }

    pub fn network(&self) -> BitcoinNetwork {
        self.network
    }

    /// The height of the wallet's chain tip (0 before the first scan).
    pub fn tip_height(&self) -> Result<u32, BitcoinError> {
        self.read(|wallet| wallet.latest_checkpoint().height())
    }

    pub fn balance(&self) -> Result<BitcoinBalance, BitcoinError> {
        self.read(|wallet| {
            let balance = wallet.balance();
            BitcoinBalance {
                confirmed: balance.confirmed.to_sat(),
                trusted_pending: balance.trusted_pending.to_sat(),
                untrusted_pending: balance.untrusted_pending.to_sat(),
                immature: balance.immature.to_sat(),
                total: balance.total().to_sat(),
            }
        })
    }

    /// The address at `index` of `keychain`, without revealing it.
    pub fn peek_address(
        &self,
        keychain: BitcoinKeychain,
        index: u32,
    ) -> Result<BitcoinAddressInfo, BitcoinError> {
        let index = checked_index(index)?;
        let info = self.read(|wallet| wallet.peek_address(keychain.into(), index))?;
        Ok(self.address_info(info))
    }

    /// The lowest revealed address of `keychain` no transaction uses, revealing
    /// the next one when all are used. The revealed index is part of the
    /// changeset.
    pub fn next_unused_address(
        &self,
        keychain: BitcoinKeychain,
    ) -> Result<BitcoinAddressInfo, BitcoinError> {
        let info = self.write(|wallet| Ok(wallet.next_unused_address(keychain.into())))?;
        Ok(self.address_info(info))
    }

    /// The highest revealed index of `keychain`, `None` before any.
    pub fn last_revealed_index(
        &self,
        keychain: BitcoinKeychain,
    ) -> Result<Option<u32>, BitcoinError> {
        self.read(|wallet| wallet.derivation_index(keychain.into()))
    }

    /// Whether `address` (of the wallet's network) is one of the wallet's
    /// revealed addresses or within the lookahead past them.
    pub fn is_mine(&self, address: String) -> Result<bool, BitcoinError> {
        let script = parse_address(&address, self.network)?.script_pubkey();
        self.read(|wallet| wallet.is_mine(script))
    }

    /// The wallet's transactions, newest first: unconfirmed (latest seen
    /// first), then confirmed by height.
    pub fn transactions(&self) -> Result<Vec<BitcoinTransaction>, BitcoinError> {
        let mut transactions = self.read(|wallet| {
            wallet
                .transactions()
                .map(|canonical| {
                    let tx = &canonical.tx_node.tx;
                    let (sent, received) = wallet.sent_and_received(tx);
                    let (confirmation_time, last_seen) = match &canonical.chain_position {
                        ChainPosition::Confirmed { anchor, .. } => {
                            (Some(anchor.confirmation_time), None)
                        }
                        ChainPosition::Unconfirmed { last_seen, .. } => (None, *last_seen),
                    };
                    BitcoinTransaction {
                        txid: canonical.tx_node.txid.to_string(),
                        sent: sent.to_sat(),
                        received: received.to_sat(),
                        fee: wallet.calculate_fee(tx).ok().map(Amount::to_sat),
                        confirmation_height: confirmation_height(&canonical.chain_position),
                        confirmation_time,
                        last_seen,
                    }
                })
                .collect::<Vec<_>>()
        })?;
        transactions.sort_by_key(|tx| {
            std::cmp::Reverse((
                tx.confirmation_height.is_none(),
                tx.confirmation_height.unwrap_or(0),
                tx.last_seen.unwrap_or(0),
            ))
        });
        Ok(transactions)
    }

    /// The unspent outputs, confirmed or not.
    pub fn list_unspent(&self) -> Result<Vec<BitcoinUtxo>, BitcoinError> {
        self.read(|wallet| {
            wallet
                .list_unspent()
                .map(|utxo| BitcoinUtxo {
                    txid: utxo.outpoint.txid.to_string(),
                    vout: utxo.outpoint.vout,
                    value: utxo.txout.value.to_sat(),
                    address: self
                        .address_of(&utxo.txout.script_pubkey)
                        .unwrap_or_default(),
                    keychain: utxo.keychain.into(),
                    index: utxo.derivation_index,
                    confirmation_height: confirmation_height(&utxo.chain_position),
                })
                .collect()
        })
    }

    /// Builds the unsigned PSBT of `request`, signaling RBF, with change (if
    /// any) to a fresh change address. `send_all` spends every UTXO to its
    /// single recipient.
    ///
    /// Fails with `InvalidAddress`/`WrongNetwork` for a recipient,
    /// `InvalidFeeRate`, `Dust` for an amount below the dust limit, and
    /// `InsufficientFunds`. Call `cancel` if the PSBT is not broadcast.
    pub async fn build_send(
        &self,
        request: BitcoinSendRequest,
    ) -> Result<Arc<BitcoinPsbt>, BitcoinError> {
        let rate = fee_rate(request.fee_rate_sat_per_kvb)?;
        let recipients = request
            .recipients
            .iter()
            .map(|recipient| {
                let script = parse_address(&recipient.address, self.network)?.script_pubkey();
                Ok((script, Amount::from_sat(recipient.amount)))
            })
            .collect::<Result<Vec<_>, BitcoinError>>()?;
        if recipients.is_empty() {
            return Err(BitcoinError::invalid_argument("no recipient"));
        }
        if request.send_all && recipients.len() != 1 {
            return Err(BitcoinError::invalid_argument(
                "send_all takes exactly one recipient",
            ));
        }
        let send_all = request.send_all;
        let inner = self
            .write_off_thread(move |wallet| {
                let mut builder = wallet.build_tx();
                builder.fee_rate(rate);
                if send_all {
                    let (script, _) = recipients.into_iter().next().expect("one recipient");
                    builder.drain_wallet().drain_to(script);
                } else {
                    builder.set_recipients(recipients);
                }
                Ok(builder.finish()?)
            })
            .await?;
        Ok(Arc::new(BitcoinPsbt { inner }))
    }

    /// Builds a replacement (RBF) of the unconfirmed wallet transaction `txid`
    /// paying `fee_rate_sat_per_kvb`, taking the extra fee from its change.
    ///
    /// Fails with `FeeRateTooLow` when the rate is not at least 1 sat/vB above
    /// the original's, and `Wallet` when the transaction is unknown,
    /// confirmed or does not signal RBF.
    pub async fn build_fee_bump(
        &self,
        txid: String,
        fee_rate_sat_per_kvb: u64,
    ) -> Result<Arc<BitcoinPsbt>, BitcoinError> {
        let txid = self::txid(&txid)?;
        let rate = fee_rate(fee_rate_sat_per_kvb)?;
        let inner = self
            .write_off_thread(move |wallet| {
                let mut builder = wallet.build_fee_bump(txid)?;
                builder.fee_rate(rate);
                Ok(builder.finish()?)
            })
            .await?;
        Ok(Arc::new(BitcoinPsbt { inner }))
    }

    /// Releases the change addresses `psbt` (built by this wallet and not
    /// broadcast) reserved, so the next build reuses them.
    pub fn cancel(&self, psbt: &BitcoinPsbt) -> Result<(), BitcoinError> {
        self.write(|wallet| {
            for output in &psbt.inner.unsigned_tx.output {
                if let Some((KeychainKind::Internal, index)) =
                    wallet.derivation_of_spk(output.script_pubkey.clone())
                {
                    wallet.unmark_used(KeychainKind::Internal, index);
                }
            }
            Ok(())
        })
    }

    /// Adds a transaction just broadcast (hex), seen in the mempool at
    /// `last_seen` (Unix seconds), until a scan confirms or replaces it.
    ///
    /// Returns whether the wallet holds it: `false` for a transaction unrelated
    /// to the wallet or spending its outputs without valid signatures.
    pub fn apply_unconfirmed(&self, tx_hex: String, last_seen: u64) -> Result<bool, BitcoinError> {
        let tx: Transaction =
            deserialize_hex(tx_hex.trim()).map_err(BitcoinError::invalid_transaction)?;
        let txid = tx.compute_txid();
        self.write(|wallet| {
            wallet.apply_unconfirmed_txs([(tx, last_seen)]);
            Ok(wallet.get_tx(txid).is_some())
        })
    }

    /// The PSBT's inputs and outputs with what belongs to this wallet, and its
    /// fee.
    pub fn psbt_details(&self, psbt: &BitcoinPsbt) -> Result<BitcoinPsbtDetails, BitcoinError> {
        let inner = &psbt.inner;
        self.read(|wallet| {
            let owner = |script: &ScriptBuf| {
                wallet
                    .derivation_of_spk(script.clone())
                    .map(|(keychain, _)| BitcoinKeychain::from(keychain))
            };
            let inputs: Vec<BitcoinPsbtInput> = inner
                .unsigned_tx
                .input
                .iter()
                .enumerate()
                .map(|(index, txin)| {
                    let outpoint = txin.previous_output;
                    let input = &inner.inputs[index];
                    let spent: Option<TxOut> = input
                        .witness_utxo
                        .clone()
                        .or_else(|| {
                            input
                                .non_witness_utxo
                                .as_ref()
                                .filter(|tx| tx.compute_txid() == outpoint.txid)?
                                .output
                                .get(outpoint.vout as usize)
                                .cloned()
                        })
                        .or_else(|| wallet.tx_graph().get_txout(outpoint).cloned());
                    let keychain = spent.as_ref().and_then(|spent| owner(&spent.script_pubkey));
                    BitcoinPsbtInput {
                        txid: outpoint.txid.to_string(),
                        vout: outpoint.vout,
                        amount: spent.map(|spent| spent.value.to_sat()),
                        is_mine: keychain.is_some(),
                        keychain,
                    }
                })
                .collect();
            let outputs: Vec<BitcoinPsbtOutput> = inner
                .unsigned_tx
                .output
                .iter()
                .map(|output| {
                    let keychain = owner(&output.script_pubkey);
                    BitcoinPsbtOutput {
                        address: self.address_of(&output.script_pubkey),
                        amount: output.value.to_sat(),
                        is_mine: keychain.is_some(),
                        keychain,
                    }
                })
                .collect();
            let fee = inputs
                .iter()
                .map(|input| input.amount)
                .sum::<Option<u64>>()
                .and_then(|spent| {
                    spent.checked_sub(outputs.iter().map(|output| output.amount).sum())
                });
            BitcoinPsbtDetails {
                inputs,
                outputs,
                fee,
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use bdk_wallet::bitcoin::hashes::Hash;
    use bdk_wallet::bitcoin::{BlockHash, OutPoint, Sequence, TxIn, absolute, transaction};
    use bdk_wallet::chain::{BlockId, ConfirmationBlockTime};
    use bdk_wallet::test_utils::{insert_anchor, insert_checkpoint};

    use super::super::signer::BitcoinSigner;
    use super::super::signer::tests::{ABANDON, OTHER, block_on, signer};
    use super::*;

    const NETWORK: BitcoinNetwork = BitcoinNetwork::Regtest;

    fn wallet_of(signer: &BitcoinSigner) -> Arc<BitcoinWallet> {
        BitcoinWallet::new(signer.descriptors().unwrap(), NETWORK).unwrap()
    }

    /// A transaction from a foreign outpoint paying `sats` to each address.
    fn funding_hex(payments: &[(&str, u64)], seed: u8) -> String {
        let tx = Transaction {
            version: transaction::Version::TWO,
            lock_time: absolute::LockTime::ZERO,
            input: vec![TxIn {
                previous_output: OutPoint::new(Txid::from_byte_array([seed; 32]), 0),
                sequence: Sequence::MAX,
                ..TxIn::default()
            }],
            output: payments
                .iter()
                .map(|(address, sats)| TxOut {
                    value: Amount::from_sat(*sats),
                    script_pubkey: parse_address(address, NETWORK).unwrap().script_pubkey(),
                })
                .collect(),
        };
        bdk_wallet::bitcoin::consensus::encode::serialize_hex(&tx)
    }

    fn funded() -> (Arc<BitcoinSigner>, Arc<BitcoinWallet>) {
        let signer = signer(ABANDON, NETWORK, 0);
        let wallet = wallet_of(&signer);
        let receive = wallet
            .next_unused_address(BitcoinKeychain::External)
            .unwrap();
        assert_eq!(receive.index, 0);
        assert!(
            wallet
                .apply_unconfirmed(funding_hex(&[(&receive.address, 100_000)], 1), 1_000)
                .unwrap()
        );
        (signer, wallet)
    }

    fn foreign_address() -> String {
        signer(OTHER, NETWORK, 0)
            .address(BitcoinKeychain::External, 0)
            .unwrap()
    }

    fn send(sats: u64, send_all: bool) -> BitcoinSendRequest {
        BitcoinSendRequest {
            recipients: vec![BitcoinRecipient {
                address: foreign_address(),
                amount: sats,
            }],
            fee_rate_sat_per_kvb: 2_000,
            send_all,
        }
    }

    #[test]
    fn build_sign_extract_and_bump() {
        let (signer, wallet) = funded();
        assert_eq!(wallet.balance().unwrap().untrusted_pending, 100_000);
        assert_eq!(wallet.balance().unwrap().total, 100_000);

        let psbt = block_on(wallet.build_send(send(30_000, false))).unwrap();
        assert!(
            psbt.inner
                .unsigned_tx
                .input
                .iter()
                .all(|input| input.sequence.is_rbf())
        );
        let details = wallet.psbt_details(&psbt).unwrap();
        assert_eq!(details.inputs.len(), 1);
        assert!(details.inputs[0].is_mine);
        assert_eq!(details.inputs[0].amount, Some(100_000));
        let payment = details
            .outputs
            .iter()
            .find(|output| !output.is_mine)
            .unwrap();
        assert_eq!(payment.amount, 30_000);
        assert_eq!(payment.address.as_deref(), Some(foreign_address().as_str()));
        let change = details
            .outputs
            .iter()
            .find(|output| output.is_mine)
            .unwrap();
        assert_eq!(change.keychain, Some(BitcoinKeychain::Internal));
        assert_eq!(details.fee, Some(psbt.fee().unwrap()));
        assert!(!psbt.is_finalized());
        assert!(psbt.extract_tx_hex().is_err());

        let estimated_vsize = psbt.vsize();
        let rate = psbt.fee_rate_sat_per_kvb().unwrap();
        // BDK pays 2,000 sat/kvB on the weight; vsize rounds the weight up.
        assert!((1_980..2_100).contains(&rate), "{rate}");

        let signed = block_on(signer.sign_psbt(&psbt, None, None)).unwrap();
        assert!(signed.is_finalized());
        assert_eq!(signed.txid(), psbt.txid());
        assert!(signed.vsize() <= estimated_vsize);
        let tx_hex = signed.extract_tx_hex().unwrap();

        assert!(wallet.apply_unconfirmed(tx_hex, 2_000).unwrap());
        let balance = wallet.balance().unwrap();
        assert_eq!(balance.total, 100_000 - 30_000 - psbt.fee().unwrap());
        assert_eq!(balance.trusted_pending, balance.total);
        let transactions = wallet.transactions().unwrap();
        assert_eq!(transactions.len(), 2);
        assert_eq!(transactions[0].txid, psbt.txid());
        assert_eq!(transactions[0].sent, 100_000);
        assert_eq!(transactions[0].fee, Some(psbt.fee().unwrap()));
        assert_eq!(transactions[0].last_seen, Some(2_000));
        assert_eq!(transactions[1].received, 100_000);
        assert_eq!(wallet.list_unspent().unwrap().len(), 1);

        // Bump: at least 1 sat/vB more is required.
        match block_on(wallet.build_fee_bump(psbt.txid(), 2_500)) {
            Err(BitcoinError::FeeRateTooLow {
                required_sat_per_kvb,
            }) => assert!((3_000..3_100).contains(&required_sat_per_kvb)),
            other => panic!("{other:?}"),
        }
        let bump = block_on(wallet.build_fee_bump(psbt.txid(), 5_000)).unwrap();
        assert_ne!(bump.txid(), psbt.txid());
        assert!(bump.fee().unwrap() > psbt.fee().unwrap());
        let bumped = block_on(signer.sign_psbt(&bump, None, None)).unwrap();
        assert!(
            wallet
                .apply_unconfirmed(bumped.extract_tx_hex().unwrap(), 3_000)
                .unwrap()
        );
        assert_eq!(wallet.transactions().unwrap()[0].txid, bump.txid());
        assert!(block_on(wallet.build_fee_bump("00".repeat(32), 5_000)).is_err());
    }

    #[test]
    fn send_all_and_failures() {
        let (signer, wallet) = funded();
        let psbt = block_on(wallet.build_send(send(0, true))).unwrap();
        let details = wallet.psbt_details(&psbt).unwrap();
        assert_eq!(details.outputs.len(), 1);
        assert!(!details.outputs[0].is_mine);
        assert_eq!(details.outputs[0].amount + psbt.fee().unwrap(), 100_000);
        block_on(signer.sign_psbt(&psbt, None, None))
            .unwrap()
            .extract_tx_hex()
            .unwrap();

        match block_on(wallet.build_send(send(200_000, false))) {
            Err(BitcoinError::InsufficientFunds { needed, available }) => {
                assert!(needed > 200_000);
                assert_eq!(available, 100_000);
            }
            other => panic!("{other:?}"),
        }
        assert!(matches!(
            block_on(wallet.build_send(send(100, false))),
            Err(BitcoinError::Dust { index: 0 })
        ));
        let mut wrong_network = send(10_000, false);
        wrong_network.recipients[0].address =
            "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu".to_owned();
        assert!(matches!(
            block_on(wallet.build_send(wrong_network)),
            Err(BitcoinError::WrongNetwork { .. })
        ));
        let mut invalid = send(10_000, false);
        invalid.recipients[0].address = "bcrt1qinvalid".to_owned();
        assert!(matches!(
            block_on(wallet.build_send(invalid)),
            Err(BitcoinError::InvalidAddress { .. })
        ));
        let mut free = send(10_000, false);
        free.fee_rate_sat_per_kvb = 0;
        assert!(matches!(
            block_on(wallet.build_send(free)),
            Err(BitcoinError::InvalidFeeRate { sat_per_kvb: 0 })
        ));
        let mut two = send(10_000, true);
        two.recipients.push(two.recipients[0].clone());
        assert!(block_on(wallet.build_send(two)).is_err());

        // The other account cannot sign this wallet's PSBT.
        let other = BitcoinSigner::new(ABANDON.to_owned(), NETWORK, 1).unwrap();
        assert!(matches!(
            block_on(other.sign_psbt(&psbt, None, None)),
            Err(BitcoinError::Signing { .. })
        ));
    }

    #[test]
    fn cancel_releases_the_change_address() {
        let (_, wallet) = funded();
        let change_of = |psbt: &BitcoinPsbt| {
            wallet
                .psbt_details(psbt)
                .unwrap()
                .outputs
                .into_iter()
                .find(|output| output.keychain == Some(BitcoinKeychain::Internal))
                .unwrap()
                .address
        };
        let first = block_on(wallet.build_send(send(10_000, false))).unwrap();
        let second = block_on(wallet.build_send(send(10_000, false))).unwrap();
        assert_ne!(change_of(&first), change_of(&second));
        wallet.cancel(&second).unwrap();
        wallet.cancel(&first).unwrap();
        let third = block_on(wallet.build_send(send(10_000, false))).unwrap();
        assert_eq!(change_of(&third), change_of(&first));
    }

    #[test]
    fn confirmed_funds_and_ordering() {
        let (_, wallet) = funded();
        let funding_txid = wallet.transactions().unwrap()[0].txid.clone();
        {
            let mut state = wallet.state.lock().unwrap();
            let block = BlockId {
                height: 100,
                hash: BlockHash::from_byte_array([7; 32]),
            };
            insert_checkpoint(&mut state.wallet, block);
            insert_anchor(
                &mut state.wallet,
                Txid::from_str(&funding_txid).unwrap(),
                ConfirmationBlockTime {
                    block_id: block,
                    confirmation_time: 1_700_000_000,
                },
            );
            state.stage();
        }
        assert_eq!(wallet.tip_height().unwrap(), 100);
        assert_eq!(wallet.balance().unwrap().confirmed, 100_000);
        let utxos = wallet.list_unspent().unwrap();
        assert_eq!(utxos[0].confirmation_height, Some(100));
        assert_eq!(utxos[0].keychain, BitcoinKeychain::External);
        assert_eq!(utxos[0].index, 0);
        let tx = &wallet.transactions().unwrap()[0];
        assert_eq!(tx.confirmation_height, Some(100));
        assert_eq!(tx.confirmation_time, Some(1_700_000_000));
        assert_eq!(tx.last_seen, None);

        // A newer unconfirmed receive is listed first.
        let next = wallet
            .next_unused_address(BitcoinKeychain::External)
            .unwrap();
        assert_eq!(next.index, 1);
        wallet
            .apply_unconfirmed(funding_hex(&[(&next.address, 5_000)], 2), 5_000)
            .unwrap();
        let transactions = wallet.transactions().unwrap();
        assert_eq!(transactions[0].confirmation_height, None);
        assert_eq!(transactions[1].txid, funding_txid);
    }

    #[test]
    fn changeset_round_trip() {
        let (signer, wallet) = funded();
        wallet
            .next_unused_address(BitcoinKeychain::External)
            .unwrap();
        let psbt = block_on(wallet.build_send(send(10_000, false))).unwrap();
        let signed = block_on(signer.sign_psbt(&psbt, None, None)).unwrap();
        wallet
            .apply_unconfirmed(signed.extract_tx_hex().unwrap(), 2_000)
            .unwrap();

        let json = wallet.changeset_json().unwrap();
        assert!(!json.contains("prv"));
        let descriptors = signer.descriptors().unwrap();
        let loaded = BitcoinWallet::load(json.clone(), descriptors.clone(), NETWORK).unwrap();
        assert_eq!(loaded.balance().unwrap(), wallet.balance().unwrap());
        assert_eq!(
            loaded.transactions().unwrap(),
            wallet.transactions().unwrap()
        );
        assert_eq!(
            loaded.list_unspent().unwrap(),
            wallet.list_unspent().unwrap()
        );
        for keychain in [BitcoinKeychain::External, BitcoinKeychain::Internal] {
            assert_eq!(
                loaded.last_revealed_index(keychain).unwrap(),
                wallet.last_revealed_index(keychain).unwrap()
            );
        }
        // Receive 0 was funded, so the second `next_unused_address` revealed 1.
        assert_eq!(
            loaded
                .last_revealed_index(BitcoinKeychain::External)
                .unwrap(),
            Some(1)
        );
        assert_eq!(loaded.changeset_json().unwrap(), json);

        // Other descriptors, network or data are refused.
        let other = signer_descriptors(1);
        assert!(matches!(
            BitcoinWallet::load(json.clone(), other, NETWORK),
            Err(BitcoinError::Persistence { .. })
        ));
        assert!(matches!(
            BitcoinWallet::load(json.clone(), descriptors.clone(), BitcoinNetwork::Signet),
            Err(BitcoinError::Persistence { .. })
        ));
        assert!(matches!(
            BitcoinWallet::load("{".to_owned(), descriptors.clone(), NETWORK),
            Err(BitcoinError::Persistence { .. })
        ));
        assert!(matches!(
            BitcoinWallet::load("{}".to_owned(), descriptors, NETWORK),
            Err(BitcoinError::Persistence { .. })
        ));
    }

    fn signer_descriptors(account: u32) -> BitcoinDescriptors {
        signer(ABANDON, NETWORK, account).descriptors().unwrap()
    }

    #[test]
    fn addresses_and_descriptors() {
        let signer = signer(ABANDON, NETWORK, 0);
        let wallet = wallet_of(&signer);
        assert_eq!(
            wallet
                .last_revealed_index(BitcoinKeychain::External)
                .unwrap(),
            None
        );
        let peeked = wallet.peek_address(BitcoinKeychain::Internal, 4).unwrap();
        assert_eq!(
            peeked.address,
            signer.address(BitcoinKeychain::Internal, 4).unwrap()
        );
        assert!(
            wallet
                .peek_address(BitcoinKeychain::External, 1 << 31)
                .is_err()
        );
        assert!(wallet.is_mine(peeked.address).unwrap());
        assert!(!wallet.is_mine(foreign_address()).unwrap());
        assert!(matches!(
            wallet.is_mine("bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu".to_owned()),
            Err(BitcoinError::WrongNetwork { .. })
        ));
        // Unchanged next unused address until it is used.
        let first = wallet
            .next_unused_address(BitcoinKeychain::External)
            .unwrap();
        assert_eq!(
            wallet
                .next_unused_address(BitcoinKeychain::External)
                .unwrap(),
            first
        );

        // Mainnet keys on regtest, private descriptors and garbage are refused.
        let mainnet = signer_of_network(BitcoinNetwork::Mainnet);
        assert!(matches!(
            BitcoinWallet::new(mainnet, NETWORK),
            Err(BitcoinError::InvalidDescriptor { .. })
        ));
        let private = BitcoinDescriptors {
            external: "wpkh(tprv8ZgxMBicQKsPd3EupYiPRhaMooHKUHJxNsTfYuScep13go8QFfHdtkG9nRkFGb7busX4isf6X9dURGCoKgitaApQ6MupRhZMcELAxTBRJgS/0/*)".to_owned(),
            internal: "wpkh(tprv8ZgxMBicQKsPd3EupYiPRhaMooHKUHJxNsTfYuScep13go8QFfHdtkG9nRkFGb7busX4isf6X9dURGCoKgitaApQ6MupRhZMcELAxTBRJgS/1/*)".to_owned(),
        };
        match BitcoinWallet::new(private, NETWORK) {
            Err(BitcoinError::InvalidDescriptor { msg }) => assert!(!msg.contains("tprv")),
            Err(other) => panic!("{other:?}"),
            Ok(_) => panic!("accepted a private descriptor"),
        }
        assert!(
            BitcoinWallet::new(
                BitcoinDescriptors {
                    external: "nonsense".to_owned(),
                    internal: "nonsense".to_owned()
                },
                NETWORK
            )
            .is_err()
        );
    }

    fn signer_of_network(network: BitcoinNetwork) -> BitcoinDescriptors {
        signer(ABANDON, network, 0).descriptors().unwrap()
    }
}
