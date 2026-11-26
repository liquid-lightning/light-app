//! Plain data types exposed to Kotlin/Swift through UniFFI.

/// Errors surfaced to the mobile side.
#[derive(Debug, thiserror::Error, uniffi::Error)]
#[uniffi(flat_error)]
pub enum CoreError {
    #[error("{0}")]
    Msg(String),
}

impl From<anyhow::Error> for CoreError {
    fn from(e: anyhow::Error) -> Self {
        CoreError::Msg(format!("{e:#}"))
    }
}

/// Map any displayable error (e.g. tonic::Status) into a CoreError.
pub fn rpc_err<E: std::fmt::Display>(e: E) -> CoreError {
    CoreError::Msg(format!("rpc error: {e}"))
}

pub type CoreResult<T> = Result<T, CoreError>;

// ---------------------------------------------------------------------------
// Node / info
// ---------------------------------------------------------------------------

/// Result of `register_node`: the new node's id and recovery mnemonic
/// (show it to the user once, then never again) plus opaque device
/// credentials to persist and pass to `connect_node` from now on — no
/// mnemonic/passphrase needed again after this.
#[derive(uniffi::Record, Clone, Debug)]
pub struct RegisterResult {
    pub node_id: String,
    pub mnemonic: String,
    pub device_creds: Vec<u8>,
}

/// Mirrors ember's own `NodePhase` wire enum (the scheduler's view of
/// whether the node's pod exists and is ready, independent of whether any
/// CLN RPC has actually succeeded) — not CLN's own lightning-level state.
/// `Stopped` covers both "never started" and "idled down and will wake on
/// the next real RPC" (see ember's idle-reaper).
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum NodePhase {
    Unknown,
    Provisioning,
    Running,
    Stopped,
    Failed,
    Deleting,
}

/// Result of `recover_node`: same shape as [`RegisterResult`] minus the
/// mnemonic (the caller already has it — it's what they just recovered
/// with).
#[derive(uniffi::Record, Clone, Debug)]
pub struct RecoverResult {
    pub node_id: String,
    pub device_creds: Vec<u8>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct NodeInfo {
    pub id: String,
    pub alias: String,
    pub color: String,
    pub network: String,
    pub blockheight: u32,
    pub version: String,
    pub num_peers: u32,
    pub num_active_channels: u32,
    pub num_inactive_channels: u32,
    pub num_pending_channels: u32,
    pub fees_collected_msat: u64,
    /// "id@host:port" when the node has a public address, otherwise just the id.
    pub connect_string: String,
}

// ---------------------------------------------------------------------------
// Funds / liquidity
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct OnchainOutput {
    pub txid: String,
    pub output: u32,
    pub amount_msat: u64,
    pub address: Option<String>,
    /// unconfirmed | confirmed | spent | immature
    pub status: String,
    pub blockheight: Option<u32>,
    pub reserved: bool,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct FundsChannel {
    pub peer_id: String,
    pub our_amount_msat: u64,
    pub amount_msat: u64,
    pub funding_txid: String,
    pub funding_output: u32,
    pub connected: bool,
    pub state: String,
    pub short_channel_id: Option<String>,
    pub channel_id: String,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct Funds {
    pub outputs: Vec<OnchainOutput>,
    pub channels: Vec<FundsChannel>,
    // Convenience aggregates (computed in Rust so every UI gets them for free).
    /// Confirmed and still free: excludes outputs `reserved` as inputs of a
    /// broadcast-but-unmined send (CLN keeps those "confirmed" until the
    /// spend is mined, so counting them would show the old UTXO alongside
    /// the send's own change).
    pub onchain_confirmed_msat: u64,
    pub onchain_unconfirmed_msat: u64,
    pub outbound_msat: u64,
    pub inbound_msat: u64,
}

// ---------------------------------------------------------------------------
// Channels
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct PeerChannel {
    pub peer_id: String,
    /// Node alias from gossip (listnodes) — None when the peer is unknown
    /// to our gossip store or has no alias.
    pub peer_alias: Option<String>,
    pub peer_connected: bool,
    pub state: String,
    /// Liquid asset channels only: the issued asset id (as elements-cli
    /// prints it) the channel's balance is in - every `*_msat` amount
    /// below is then that asset's msat (1000 per base unit), not L-BTC.
    /// None for ordinary L-BTC channels.
    pub asset: Option<String>,
    pub channel_id: Option<String>,
    pub short_channel_id: Option<String>,
    pub funding_txid: Option<String>,
    pub funding_outnum: Option<u32>,
    pub opener: String,
    pub is_private: Option<bool>,
    pub to_us_msat: Option<u64>,
    pub total_msat: Option<u64>,
    /// total - to_us (what the peer owns in this channel)
    pub to_them_msat: Option<u64>,
    pub spendable_msat: Option<u64>,
    pub receivable_msat: Option<u64>,
    pub our_reserve_msat: Option<u64>,
    pub their_reserve_msat: Option<u64>,
    pub fee_base_msat: Option<u64>,
    pub fee_proportional_millionths: Option<u32>,
    pub dust_limit_msat: Option<u64>,
    pub our_to_self_delay: Option<u32>,
    pub their_to_self_delay: Option<u32>,
    pub max_accepted_htlcs: Option<u32>,
    pub htlc_count: u32,
    pub in_payments_fulfilled: Option<u64>,
    pub in_fulfilled_msat: Option<u64>,
    pub out_payments_fulfilled: Option<u64>,
    pub out_fulfilled_msat: Option<u64>,
    pub alias_local: Option<String>,
    pub alias_remote: Option<String>,
    pub status: Vec<String>,
    pub last_stable_connection: Option<u64>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct OpenChannelParams {
    pub peer_id: String,
    /// Amount in satoshi; ignored when `all` is true.
    pub amount_sat: u64,
    pub all: bool,
    /// "slow" | "normal" | "urgent" | "<n>perkw" | "<n>perkb"
    pub feerate: Option<String>,
    pub announce: Option<bool>,
    pub push_msat: Option<u64>,
    pub close_to: Option<String>,
    pub minconf: Option<u32>,
    pub mindepth: Option<u32>,
    /// Amount in satoshi - `fundchannel`'s own `reserve` parameter is
    /// satoshi-denominated, like `amount_sat` above, not msat.
    pub reserve_sat: Option<u64>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct OpenChannelResult {
    pub txid: String,
    pub outnum: u32,
    pub channel_id: String,
    pub close_to: Option<String>,
    pub mindepth: Option<u32>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct CloseChannelParams {
    /// Channel id, short channel id or peer id.
    pub id: String,
    /// Seconds to wait for the peer before falling back to a unilateral close.
    pub unilateral_timeout: Option<u32>,
    pub destination: Option<String>,
    pub fee_negotiation_step: Option<String>,
    pub force_lease_closed: Option<bool>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct CloseChannelResult {
    /// mutual | unilateral | unopened
    pub close_type: String,
    pub txids: Vec<String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct ConnectPeerResult {
    pub id: String,
    pub direction: String,
    pub address: Option<String>,
}

// ---------------------------------------------------------------------------
// On-chain
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct NewAddressResult {
    pub bech32: Option<String>,
    pub p2tr: Option<String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct WithdrawParams {
    pub destination: String,
    /// Amount in satoshi; ignored when `all` is true.
    pub amount_sat: u64,
    pub all: bool,
    pub minconf: Option<u32>,
    /// "slow" | "normal" | "urgent" | "<n>perkw" | "<n>perkb"
    pub feerate: Option<String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct WithdrawResult {
    pub txid: String,
    pub tx: String,
    pub psbt: String,
}

// ---------------------------------------------------------------------------
// Routes (askrene getroutes)
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct GetRoutesParams {
    /// None => route from our own node.
    pub source: Option<String>,
    pub destination: String,
    pub amount_msat: u64,
    pub layers: Vec<String>,
    pub maxfee_msat: u64,
    pub final_cltv: Option<u32>,
    pub maxdelay: Option<u32>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct RouteHop {
    pub short_channel_id_dir: Option<String>,
    pub next_node_id: String,
    /// Amount entering this hop (includes downstream fees).
    pub amount_msat: u64,
    pub delay: u32,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct Route {
    pub probability_ppm: u64,
    /// Amount this part delivers to the destination.
    pub amount_msat: u64,
    pub final_cltv: Option<u32>,
    pub path: Vec<RouteHop>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct RoutesResult {
    pub probability_ppm: u64,
    pub routes: Vec<Route>,
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct CreateInvoiceParams {
    /// None means "any amount".
    pub amount_msat: Option<u64>,
    pub description: String,
    pub label: String,
    /// Seconds until the invoice expires (CLN default: 7 days).
    pub expiry: Option<u64>,
    pub fallbacks: Vec<String>,
    pub preimage_hex: Option<String>,
    pub cltv: Option<u32>,
    pub deschashonly: Option<bool>,
    pub exposeprivatechannels: Vec<String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct CreateInvoiceResult {
    pub bolt11: String,
    pub payment_hash: String,
    pub payment_secret: String,
    pub expires_at: u64,
    pub created_index: u64,
    pub warning: Option<String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct ListInvoicesParams {
    pub label: Option<String>,
    pub invstring: Option<String>,
    pub payment_hash_hex: Option<String>,
    /// "created" | "updated"
    pub index: Option<String>,
    pub start: Option<u64>,
    pub limit: Option<u32>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct InvoiceEntry {
    pub label: String,
    pub description: Option<String>,
    pub payment_hash: String,
    /// The issued asset an asset invoice is in (assetchan-invoice notes it
    /// in the datastore under assetchan/invoice/<payment_hash>); None for
    /// an ordinary L-BTC invoice. Its `*_msat` amounts are then that
    /// asset's msat (1000 per base unit).
    pub asset: Option<String>,
    /// unpaid | paid | expired
    pub status: String,
    pub expires_at: u64,
    pub amount_msat: Option<u64>,
    pub amount_received_msat: Option<u64>,
    pub bolt11: Option<String>,
    pub bolt12: Option<String>,
    pub pay_index: Option<u64>,
    pub paid_at: Option<u64>,
    pub payment_preimage: Option<String>,
    pub created_index: u64,
    pub updated_index: Option<u64>,
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct PayParams {
    pub bolt11: String,
    pub amount_msat: Option<u64>,
    pub label: Option<String>,
    pub riskfactor: Option<f64>,
    pub maxfeepercent: Option<f64>,
    pub retry_for: Option<u32>,
    pub maxdelay: Option<u32>,
    pub exemptfee_msat: Option<u64>,
    pub maxfee_msat: Option<u64>,
    pub description: Option<String>,
    pub exclude: Vec<String>,
    pub partial_msat: Option<u64>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct PayResult {
    pub payment_preimage: String,
    pub payment_hash: String,
    pub destination: Option<String>,
    pub created_at: f64,
    pub parts: u32,
    pub amount_msat: u64,
    pub amount_sent_msat: u64,
    /// complete | pending | failed
    pub status: String,
    pub warning_partial_completion: Option<String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct XpayParams {
    pub invstring: String,
    pub amount_msat: Option<u64>,
    pub maxfee_msat: Option<u64>,
    pub layers: Vec<String>,
    pub retry_for: Option<u32>,
    pub partial_msat: Option<u64>,
    pub maxdelay: Option<u32>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct XpayResult {
    pub payment_preimage: String,
    pub failed_parts: u64,
    pub successful_parts: u64,
    pub amount_msat: u64,
    pub amount_sent_msat: u64,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct RenepayParams {
    pub invstring: String,
    pub amount_msat: Option<u64>,
    pub maxfee_msat: Option<u64>,
    pub maxdelay: Option<u32>,
    pub retry_for: Option<u32>,
    pub description: Option<String>,
    pub label: Option<String>,
    pub exclude: Vec<String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct RenepayResult {
    pub payment_preimage: String,
    pub payment_hash: String,
    pub created_at: f64,
    pub parts: u32,
    pub amount_msat: u64,
    pub amount_sent_msat: u64,
    /// complete | pending | failed
    pub status: String,
    pub bolt11: Option<String>,
    pub bolt12: Option<String>,
    pub groupid: Option<u64>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct ListPaysParams {
    pub bolt11: Option<String>,
    pub payment_hash_hex: Option<String>,
    /// "pending" | "complete" | "failed"
    pub status: Option<String>,
    /// "created" | "updated"
    pub index: Option<String>,
    pub start: Option<u64>,
    pub limit: Option<u32>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct PayListEntry {
    pub payment_hash: String,
    /// The issued asset the payment went out in (assetchan-pay or
    /// payassetinvoice notes it in the datastore under
    /// assetchan/pay/<payment_hash>); None for L-BTC. Its `*_msat` amounts
    /// are then that asset's msat (1000 per base unit).
    pub asset: Option<String>,
    /// pending | failed | complete
    pub status: String,
    pub destination: Option<String>,
    pub created_at: u64,
    pub completed_at: Option<u64>,
    pub label: Option<String>,
    pub bolt11: Option<String>,
    pub bolt12: Option<String>,
    pub description: Option<String>,
    pub amount_msat: Option<u64>,
    pub amount_sent_msat: Option<u64>,
    pub preimage: Option<String>,
    pub number_of_parts: Option<u64>,
    pub created_index: Option<u64>,
    pub updated_index: Option<u64>,
}

// ---------------------------------------------------------------------------
// Decode (invoice preview before paying)
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct DecodedInvoice {
    /// bolt11_invoice | bolt12_invoice | bolt12_offer | ...
    pub item_type: String,
    pub valid: bool,
    pub currency: Option<String>,
    pub amount_msat: Option<u64>,
    pub description: Option<String>,
    pub payee: Option<String>,
    pub payment_hash: Option<String>,
    pub created_at: Option<u64>,
    pub expiry: Option<u64>,
    pub min_final_cltv_expiry: Option<u32>,
    pub offer_description: Option<String>,
    pub offer_issuer: Option<String>,
    pub invoice_amount_msat: Option<u64>,
}

// ---------------------------------------------------------------------------
// On-chain wallet transactions (listtransactions)
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct WalletTxInput {
    /// Funding txid of the outpoint this input spends (display byte order).
    pub txid: String,
    pub index: u32,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct WalletTxOutput {
    pub index: u32,
    pub amount_msat: u64,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct WalletTx {
    pub txid: String,
    /// 0 = unconfirmed (still in the mempool).
    pub blockheight: u32,
    pub inputs: Vec<WalletTxInput>,
    pub outputs: Vec<WalletTxOutput>,
    /// The tx's explicit Liquid fee output (empty scriptPubKey), whoever
    /// paid it - ours only when the tx spends our inputs.
    pub fee_msat: u64,
}

// ---------------------------------------------------------------------------
// Cross-asset payments (ember's own Assets service, not a CLN proxy)
// ---------------------------------------------------------------------------

/// One asset `list_assets` offers - an opaque id (e.g. a Liquid asset id,
/// or "lbtc" for this node's own native coin), never interpreted client
/// side, just shown/passed back.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetInfo {
    pub id: String,
    pub symbol: String,
    pub name: String,
    /// Decimal places of one whole unit (Liquid asset precision): amounts
    /// stay in msat (1000 msat per base unit) and display as
    /// `base_units / 10^precision`. 8 when ember doesn't say.
    pub precision: u32,
    /// Reference price from ember's price pairs - `None` when no pair
    /// prices this asset.
    pub price: Option<AssetPrice>,
}

/// `rate_ppm` msat of `from_asset` (normally "lbtc") per 1_000_000 msat of
/// the asset, plus a flat `fee_base_msat` per swap.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetPrice {
    pub from_asset: String,
    pub rate_ppm: u64,
    pub fee_base_msat: u64,
}

/// Result of `create_asset_invoice`: `wrapped` is the self-contained
/// string to share/scan - not `bolt11` alone, since BOLT11 has no asset
/// field at all (the asset requirement is carried out-of-band in this
/// wrapper format). `bolt11`/`payment_hash` are decoded out of it
/// server-side, for display convenience only.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetInvoiceResult {
    pub wrapped: String,
    pub bolt11: String,
    pub payment_hash: String,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetQuoteTier {
    pub name: String,
    pub rate_ppm: u64,
    pub from_amount_msat: u64,
}

/// Result of `quote_asset_invoice`: an estimate only (this node's own
/// local pricing, not the swap provider's live/binding one) - see
/// `LightNode::quote_asset_invoice`'s own doc comment.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetQuote {
    pub from_asset: String,
    pub rate_ppm: u64,
    pub fee_base_msat: u64,
    pub tiers: Vec<AssetQuoteTier>,
}

/// Result of `pay_asset_invoice`.
#[derive(uniffi::Record, Clone, Debug)]
pub struct PayAssetInvoiceResult {
    pub payment_preimage: String,
    pub status: String,
}

/// One entry of `list_asset_balances` - this node's balance in one asset
/// ("lbtc" for ordinary L-BTC channels): in its channels, and on-chain in
/// its asset wallet (always 0 for "lbtc", whose on-chain funds are CLN's
/// own wallet - see `list_funds`).
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetBalance {
    pub asset: String,
    pub channel_balance_msat: u64,
    pub onchain_balance_msat: u64,
}

/// Result of `list_asset_balances`: per-asset balances, plus the L-BTC in
/// the asset wallet, which pays the on-chain fees of asset sends and asset
/// channel opens (Liquid fees are always L-BTC).
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetBalances {
    pub balances: Vec<AssetBalance>,
    pub asset_wallet_lbtc_msat: u64,
}

/// Result of `get_faucet`: the testnet faucet for one asset.
#[derive(uniffi::Record, Clone, Debug)]
pub struct FaucetInfo {
    /// False when there's no faucet for the asset (nothing else is set).
    pub enabled: bool,
    /// What one claim pays out, 1000 msat per base unit.
    pub amount_msat: u64,
    /// What the faucet still holds; None when the server couldn't read it.
    pub balance_msat: Option<u64>,
    pub interval_secs: u64,
    /// Unix time this node may claim again; 0 = now.
    pub next_claim_at: u64,
    /// This node is exempt from the cooldown.
    pub unlimited: bool,
}

/// Result of `claim_faucet`.
#[derive(uniffi::Record, Clone, Debug)]
pub struct FaucetClaim {
    pub txid: String,
    pub amount_msat: u64,
    /// Where it went: the asset wallet, or CLN's wallet for L-BTC.
    pub address: String,
    /// Unix time this node may claim again; 0 = now.
    pub next_claim_at: u64,
}

/// Net change of one asset in an asset-wallet transaction.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetTxAmount {
    /// "lbtc" for L-BTC, else the asset id.
    pub asset: String,
    /// Signed; 1000 msat per base unit.
    pub amount_msat: i64,
}

/// One transaction of the node's on-chain asset wallet (elementsd) - the
/// asset side CLN's own `list_transactions` can't see.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetWalletTx {
    pub txid: String,
    /// 0 = unconfirmed.
    pub blockheight: u32,
    pub time: u64,
    /// Net change per asset, the fee excluded.
    pub amounts: Vec<AssetTxAmount>,
    /// L-BTC fee this wallet paid (0 if it didn't fund the tx).
    pub fee_msat: u64,
    /// Each wallet entry: what moved to/from which address.
    pub outputs: Vec<AssetTxOutput>,
}

/// One entry of an asset-wallet transaction.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetTxOutput {
    /// "lbtc" for L-BTC, else the asset id.
    pub asset: String,
    /// Signed; 1000 msat per base unit.
    pub amount_msat: i64,
    /// Ours for a receive, the destination for a send.
    pub address: String,
}

/// One unspent output of the node's on-chain asset wallet (its own
/// elementsd wallet - CLN's `list_funds` never sees these).
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetUtxo {
    pub txid: String,
    pub vout: u32,
    /// "lbtc" for the wallet's L-BTC fee balance, else the asset id.
    pub asset: String,
    /// 1000 msat per base unit.
    pub amount_msat: u64,
    pub address: String,
    /// 0 = unconfirmed.
    pub confirmations: u32,
}

/// Result of `open_asset_channel`.
#[derive(uniffi::Record, Clone, Debug)]
pub struct OpenAssetChannelResult {
    pub txid: String,
    pub channel_id: String,
}

/// Result of `get_swap_service`: the shared swap-service node every
/// freshly-provisioned node gets peer-connected to by default - `None` if
/// `ember-cli set-swap-service` hasn't configured one server-side.
#[derive(uniffi::Record, Clone, Debug)]
pub struct SwapService {
    pub node_id: String,
    pub addr: String,
}
