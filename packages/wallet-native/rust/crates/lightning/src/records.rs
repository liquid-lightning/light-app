//! Records and enums of the Lightning surface, and their conversions from
//! the generated protobuf types. Amounts are `u64` msat unless the name says
//! `sat`; ids, hashes and transaction ids are lowercase hex.
//!
//! Nothing is defaulted: an optional proto field stays an `Option`, and a
//! required field or enum value the server leaves out or does not define in
//! the vendored protos fails the call with `EmberError::Internal`.

use std::collections::HashMap;

use ember_client::pb::cln as pb;
use ember_client::pb::ember::assets::v1 as assets_pb;
use ember_client::pb::ember::scheduler::v1 as scheduler_pb;

use super::error::EmberError;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn hexs(bytes: &[u8]) -> String {
    hex::encode(bytes)
}

fn msat_of(amount: Option<pb::Amount>) -> Option<u64> {
    amount.map(|a| a.msat)
}

/// A proto3 message field the proto does not mark `optional`: the server
/// always sends it.
pub(super) fn required<T>(what: &str, value: Option<T>) -> Result<T, EmberError> {
    value.ok_or_else(|| EmberError::Internal {
        msg: format!("the response has no {what}"),
    })
}

fn required_msat(what: &str, amount: Option<pb::Amount>) -> Result<u64, EmberError> {
    required(what, amount).map(|a| a.msat)
}

/// A wire enum value, which must be one the vendored protos define.
fn wire<E: TryFrom<i32>>(what: &str, value: i32) -> Result<E, EmberError> {
    E::try_from(value).map_err(|_| EmberError::Internal {
        msg: format!("unknown {what} value {value}"),
    })
}

pub(super) fn amount(msat: u64) -> pb::Amount {
    pb::Amount { msat }
}

pub(super) fn decode_hex(what: &str, value: &str) -> Result<Vec<u8>, EmberError> {
    hex::decode(value.trim())
        .map_err(|e| EmberError::invalid_argument(format!("invalid {what}: {e}")))
}

fn convert_all<P, R: TryFrom<P, Error = EmberError>>(items: Vec<P>) -> Result<Vec<R>, EmberError> {
    items.into_iter().map(R::try_from).collect()
}

// ---------------------------------------------------------------------------
// Enums mirrored from the protos
// ---------------------------------------------------------------------------

/// CLN's `ChannelState` (`primitives.proto`), variant for variant.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ChannelState {
    Openingd,
    ChanneldAwaitingLockin,
    ChanneldNormal,
    ChanneldShuttingDown,
    ClosingdSigexchange,
    ClosingdComplete,
    AwaitingUnilateral,
    FundingSpendSeen,
    Onchain,
    DualopendOpenInit,
    DualopendAwaitingLockin,
    ChanneldAwaitingSplice,
    DualopendOpenCommitted,
    DualopendOpenCommittReady,
    Closed,
}

impl From<pb::ChannelState> for ChannelState {
    fn from(state: pb::ChannelState) -> Self {
        use pb::ChannelState as W;
        match state {
            W::Openingd => Self::Openingd,
            W::ChanneldAwaitingLockin => Self::ChanneldAwaitingLockin,
            W::ChanneldNormal => Self::ChanneldNormal,
            W::ChanneldShuttingDown => Self::ChanneldShuttingDown,
            W::ClosingdSigexchange => Self::ClosingdSigexchange,
            W::ClosingdComplete => Self::ClosingdComplete,
            W::AwaitingUnilateral => Self::AwaitingUnilateral,
            W::FundingSpendSeen => Self::FundingSpendSeen,
            W::Onchain => Self::Onchain,
            W::DualopendOpenInit => Self::DualopendOpenInit,
            W::DualopendAwaitingLockin => Self::DualopendAwaitingLockin,
            W::ChanneldAwaitingSplice => Self::ChanneldAwaitingSplice,
            W::DualopendOpenCommitted => Self::DualopendOpenCommitted,
            W::DualopendOpenCommittReady => Self::DualopendOpenCommittReady,
            W::Closed => Self::Closed,
        }
    }
}

fn channel_state(value: i32) -> Result<ChannelState, EmberError> {
    wire::<pb::ChannelState>("channel state", value).map(Into::into)
}

/// Which side of a channel (opener, closer).
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ChannelSide {
    Local,
    Remote,
}

fn channel_side(value: i32) -> Result<ChannelSide, EmberError> {
    Ok(match wire::<pb::ChannelSide>("channel side", value)? {
        pb::ChannelSide::Local => ChannelSide::Local,
        pb::ChannelSide::Remote => ChannelSide::Remote,
    })
}

/// ember's view of the node's pod, not CLN's own state.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum NodePhase {
    Unspecified,
    Provisioning,
    Running,
    Stopped,
    Failed,
    Deleting,
}

impl NodePhase {
    pub(super) fn from_wire(value: i32) -> Result<Self, EmberError> {
        use scheduler_pb::NodePhase as W;
        Ok(match wire::<W>("node phase", value)? {
            W::Unspecified => Self::Unspecified,
            W::Provisioning => Self::Provisioning,
            W::Running => Self::Running,
            W::Stopped => Self::Stopped,
            W::Failed => Self::Failed,
            W::Deleting => Self::Deleting,
        })
    }
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum OutputStatus {
    Unconfirmed,
    Confirmed,
    Spent,
    Immature,
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum CloseCause {
    Unknown,
    Local,
    User,
    Remote,
    Protocol,
    Onchain,
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ConnectDirection {
    In,
    Out,
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum CloseType {
    Mutual,
    Unilateral,
    Unopened,
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum InvoiceStatus {
    Unpaid,
    Paid,
    Expired,
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum DecodedKind {
    Bolt12Offer,
    Bolt12Invoice,
    Bolt12InvoiceRequest,
    Bolt11Invoice,
    Rune,
    EmergencyRecover,
    Bolt12PayerProof,
}

#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum PaymentStatus {
    Pending,
    Failed,
    Complete,
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

/// An amount in satoshi, or everything available.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum SatAmount {
    Sat { sat: u64 },
    All,
}

impl SatAmount {
    pub(super) fn to_pb(self) -> pb::AmountSatOrAll {
        use pb::amount_sat_or_all::Value;
        pb::AmountSatOrAll {
            value: Some(match self {
                Self::Sat { sat } => Value::AmountSat(pb::AmountSat { sat }),
                Self::All => Value::All(true),
            }),
        }
    }
}

/// The address type of `new_address`.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum NodeAddressKind {
    Bech32,
    P2tr,
    All,
}

impl NodeAddressKind {
    pub(super) fn to_pb(self) -> i32 {
        use pb::newaddr_request::NewaddrAddresstype as W;
        (match self {
            Self::Bech32 => W::Bech32,
            Self::P2tr => W::P2tr,
            Self::All => W::All,
        }) as i32
    }
}

/// Which index `start` and `limit` page over in `list_invoices` and
/// `list_pays`.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum ListIndex {
    Created,
    Updated,
}

impl ListIndex {
    pub(super) fn to_invoices_pb(self) -> i32 {
        use pb::listinvoices_request::ListinvoicesIndex as W;
        (match self {
            Self::Created => W::Created,
            Self::Updated => W::Updated,
        }) as i32
    }

    pub(super) fn to_pays_pb(self) -> i32 {
        use pb::listpays_request::ListpaysIndex as W;
        (match self {
            Self::Created => W::Created,
            Self::Updated => W::Updated,
        }) as i32
    }
}

/// The datastore notes the asset plugins keep per payment hash, under
/// `assetchan/invoice/<hash>` and `assetchan/pay/<hash>`.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum NotedAssetKind {
    Invoice,
    Pay,
}

impl NotedAssetKind {
    pub(super) fn key(self) -> &'static str {
        match self {
            Self::Invoice => "invoice",
            Self::Pay => "pay",
        }
    }
}

/// Parses `slow` | `normal` | `urgent` | `<n>perkw` | `<n>perkb`.
pub(super) fn parse_feerate(text: &str) -> Result<pb::Feerate, EmberError> {
    use pb::feerate::Style;
    let text = text.trim().to_lowercase();
    let invalid = || EmberError::invalid_argument(format!("invalid feerate: {text}"));
    let style = match text.as_str() {
        "slow" => Style::Slow(true),
        "normal" => Style::Normal(true),
        "urgent" => Style::Urgent(true),
        _ => {
            if let Some(n) = text.strip_suffix("perkw") {
                Style::Perkw(n.parse().map_err(|_| invalid())?)
            } else if let Some(n) = text.strip_suffix("perkb") {
                Style::Perkb(n.parse().map_err(|_| invalid())?)
            } else {
                return Err(invalid());
            }
        }
    };
    Ok(pb::Feerate { style: Some(style) })
}

pub(super) fn optional_feerate(text: Option<String>) -> Result<Option<pb::Feerate>, EmberError> {
    text.as_deref().map(parse_feerate).transpose()
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct CreateInvoiceParams {
    /// `None`: any amount.
    pub amount_msat: Option<u64>,
    pub description: String,
    pub label: String,
    /// Seconds until the invoice expires; `None` uses CLN's default.
    pub expiry_secs: Option<u64>,
    pub fallbacks: Vec<String>,
    pub preimage_hex: Option<String>,
    pub cltv: Option<u32>,
    pub deschashonly: Option<bool>,
    pub exposeprivatechannels: Vec<String>,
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
pub struct KeysendParams {
    /// The destination node id (hex).
    pub destination: String,
    pub amount_msat: u64,
    pub label: Option<String>,
    pub maxfee_msat: Option<u64>,
    pub layers: Vec<String>,
    pub retry_for: Option<u32>,
    pub maxdelay: Option<u32>,
    pub extratlvs: HashMap<String, String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct GetRoutesParams {
    /// The source node id (hex); `None` routes from this node.
    pub source: Option<String>,
    pub destination: String,
    pub amount_msat: u64,
    pub layers: Vec<String>,
    pub maxfee_msat: u64,
    /// The destination's final CLTV delta (BOLT11 `min_final_cltv_expiry`).
    pub final_cltv: u32,
    pub maxdelay: Option<u32>,
}

// ---------------------------------------------------------------------------
// Scheduler
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct NodeSummary {
    pub node_id: String,
    pub phase: NodePhase,
    pub created_at: String,
}

impl TryFrom<scheduler_pb::NodeSummary> for NodeSummary {
    type Error = EmberError;

    fn try_from(n: scheduler_pb::NodeSummary) -> Result<Self, EmberError> {
        Ok(Self {
            node_id: n.node_id,
            phase: NodePhase::from_wire(n.phase)?,
            created_at: n.created_at,
        })
    }
}

// ---------------------------------------------------------------------------
// Node info and config
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct NodeInfo {
    pub id: String,
    pub alias: String,
    pub color: String,
    /// CLN's network name, for example `liquid-regtest`.
    pub network: String,
    pub blockheight: u32,
    pub version: String,
    pub num_peers: u32,
    pub num_active_channels: u32,
    pub num_inactive_channels: u32,
    pub num_pending_channels: u32,
    pub fees_collected_msat: u64,
    /// The addresses the node announces, as `host:port`, in CLN's order;
    /// one without a host is left out.
    pub addresses: Vec<String>,
}

impl TryFrom<pb::GetinfoResponse> for NodeInfo {
    type Error = EmberError;

    fn try_from(r: pb::GetinfoResponse) -> Result<Self, EmberError> {
        Ok(Self {
            id: hexs(&r.id),
            alias: r.alias,
            color: hexs(&r.color),
            network: r.network,
            blockheight: r.blockheight,
            version: r.version,
            num_peers: r.num_peers,
            num_active_channels: r.num_active_channels,
            num_inactive_channels: r.num_inactive_channels,
            num_pending_channels: r.num_pending_channels,
            fees_collected_msat: required_msat("fees_collected_msat", r.fees_collected_msat)?,
            addresses: r
                .address
                .iter()
                .filter_map(|a| a.address.as_ref().map(|host| format!("{host}:{}", a.port)))
                .collect(),
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct FeerateLevels {
    pub min_acceptable: u32,
    pub max_acceptable: u32,
    pub floor: u32,
    pub opening: Option<u32>,
    pub mutual_close: Option<u32>,
    pub unilateral_close: Option<u32>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct OnchainFeeEstimates {
    pub opening_channel_sat: u64,
    pub mutual_close_sat: u64,
    pub unilateral_close_sat: u64,
}

/// CLN's feerates, per 1000 virtual bytes (`perkb`).
#[derive(uniffi::Record, Clone, Debug)]
pub struct Feerates {
    pub perkb: Option<FeerateLevels>,
    pub onchain_fee_estimates: Option<OnchainFeeEstimates>,
    pub warning_missing_feerates: Option<String>,
}

impl From<pb::FeeratesResponse> for Feerates {
    fn from(r: pb::FeeratesResponse) -> Self {
        Self {
            perkb: r.perkb.map(|p| FeerateLevels {
                min_acceptable: p.min_acceptable,
                max_acceptable: p.max_acceptable,
                floor: p.floor,
                opening: p.opening,
                mutual_close: p.mutual_close,
                unilateral_close: p.unilateral_close,
            }),
            onchain_fee_estimates: r.onchain_fee_estimates.map(|e| OnchainFeeEstimates {
                opening_channel_sat: e.opening_channel_satoshis,
                mutual_close_sat: e.mutual_close_satoshis,
                unilateral_close_sat: e.unilateral_close_satoshis,
            }),
            warning_missing_feerates: r.warning_missing_feerates,
        }
    }
}

// ---------------------------------------------------------------------------
// Funds and addresses
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct OnchainOutput {
    pub txid: String,
    pub output: u32,
    pub amount_msat: u64,
    pub address: Option<String>,
    pub status: OutputStatus,
    pub blockheight: Option<u32>,
    pub reserved: bool,
}

impl TryFrom<pb::ListfundsOutputs> for OnchainOutput {
    type Error = EmberError;

    fn try_from(o: pb::ListfundsOutputs) -> Result<Self, EmberError> {
        use pb::listfunds_outputs::ListfundsOutputsStatus as W;
        Ok(Self {
            txid: hexs(&o.txid),
            output: o.output,
            amount_msat: required_msat("output amount_msat", o.amount_msat)?,
            address: o.address,
            status: match wire::<W>("output status", o.status)? {
                W::Unconfirmed => OutputStatus::Unconfirmed,
                W::Confirmed => OutputStatus::Confirmed,
                W::Spent => OutputStatus::Spent,
                W::Immature => OutputStatus::Immature,
            },
            blockheight: o.blockheight,
            reserved: o.reserved,
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct FundsChannel {
    pub peer_id: String,
    pub our_amount_msat: u64,
    pub amount_msat: u64,
    pub funding_txid: String,
    pub funding_output: u32,
    pub connected: bool,
    pub state: ChannelState,
    pub short_channel_id: Option<String>,
    pub channel_id: String,
}

impl TryFrom<pb::ListfundsChannels> for FundsChannel {
    type Error = EmberError;

    fn try_from(c: pb::ListfundsChannels) -> Result<Self, EmberError> {
        Ok(Self {
            peer_id: hexs(&c.peer_id),
            our_amount_msat: required_msat("channel our_amount_msat", c.our_amount_msat)?,
            amount_msat: required_msat("channel amount_msat", c.amount_msat)?,
            funding_txid: hexs(&c.funding_txid),
            funding_output: c.funding_output,
            connected: c.connected,
            state: channel_state(c.state)?,
            short_channel_id: c.short_channel_id,
            channel_id: hexs(&c.channel_id),
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct Funds {
    pub outputs: Vec<OnchainOutput>,
    pub channels: Vec<FundsChannel>,
}

impl TryFrom<pb::ListfundsResponse> for Funds {
    type Error = EmberError;

    fn try_from(r: pb::ListfundsResponse) -> Result<Self, EmberError> {
        Ok(Self {
            outputs: convert_all(r.outputs)?,
            channels: convert_all(r.channels)?,
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct NewAddressResult {
    pub bech32: Option<String>,
    pub p2tr: Option<String>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct WithdrawResult {
    pub txid: String,
    pub tx: String,
    pub psbt: String,
}

// ---------------------------------------------------------------------------
// Channels
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct ConnectPeerResult {
    pub id: String,
    pub direction: ConnectDirection,
    pub address: Option<String>,
}

impl TryFrom<pb::ConnectResponse> for ConnectPeerResult {
    type Error = EmberError;

    fn try_from(r: pb::ConnectResponse) -> Result<Self, EmberError> {
        use pb::connect_response::ConnectDirection as W;
        Ok(Self {
            id: hexs(&r.id),
            direction: match wire::<W>("connect direction", r.direction)? {
                W::In => ConnectDirection::In,
                W::Out => ConnectDirection::Out,
            },
            address: r.address.and_then(|a| a.address),
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct FundChannelResult {
    pub txid: String,
    pub outnum: u32,
    pub channel_id: String,
    pub mindepth: Option<u32>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct CloseChannelResult {
    pub close_type: CloseType,
    pub txids: Vec<String>,
}

impl TryFrom<pb::CloseResponse> for CloseChannelResult {
    type Error = EmberError;

    fn try_from(r: pb::CloseResponse) -> Result<Self, EmberError> {
        use pb::close_response::CloseType as W;
        Ok(Self {
            close_type: match wire::<W>("close type", r.item_type)? {
                W::Mutual => CloseType::Mutual,
                W::Unilateral => CloseType::Unilateral,
                W::Unopened => CloseType::Unopened,
            },
            txids: r.txids.iter().map(|txid| hexs(txid)).collect(),
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct PeerChannel {
    pub peer_id: String,
    pub peer_connected: bool,
    pub state: ChannelState,
    /// Asset channels only: the issued asset id; every `*_msat` amount is
    /// then that asset's msat (1000 per base unit). `None` for L-BTC.
    pub asset: Option<String>,
    pub channel_id: Option<String>,
    pub short_channel_id: Option<String>,
    pub funding_txid: Option<String>,
    pub funding_outnum: Option<u32>,
    pub opener: ChannelSide,
    pub is_private: Option<bool>,
    pub to_us_msat: Option<u64>,
    pub total_msat: Option<u64>,
    pub spendable_msat: Option<u64>,
    pub receivable_msat: Option<u64>,
    pub our_reserve_msat: Option<u64>,
    pub their_reserve_msat: Option<u64>,
    pub fee_base_msat: Option<u64>,
    pub fee_proportional_millionths: Option<u32>,
    pub htlc_count: u32,
    pub status: Vec<String>,
    pub last_stable_connection: Option<u64>,
}

impl TryFrom<pb::ListpeerchannelsChannels> for PeerChannel {
    type Error = EmberError;

    fn try_from(c: pb::ListpeerchannelsChannels) -> Result<Self, EmberError> {
        Ok(Self {
            peer_id: hexs(&c.peer_id),
            peer_connected: c.peer_connected,
            state: channel_state(c.state)?,
            asset: c.asset.as_deref().map(hexs),
            channel_id: c.channel_id.as_deref().map(hexs),
            short_channel_id: c.short_channel_id,
            funding_txid: c.funding_txid.as_deref().map(hexs),
            funding_outnum: c.funding_outnum,
            opener: channel_side(c.opener)?,
            is_private: c.private,
            to_us_msat: msat_of(c.to_us_msat),
            total_msat: msat_of(c.total_msat),
            spendable_msat: msat_of(c.spendable_msat),
            receivable_msat: msat_of(c.receivable_msat),
            our_reserve_msat: msat_of(c.our_reserve_msat),
            their_reserve_msat: msat_of(c.their_reserve_msat),
            fee_base_msat: msat_of(c.fee_base_msat),
            fee_proportional_millionths: c.fee_proportional_millionths,
            htlc_count: c.htlcs.len() as u32,
            status: c.status,
            last_stable_connection: c.last_stable_connection,
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct ClosedChannel {
    pub peer_id: Option<String>,
    pub channel_id: String,
    pub short_channel_id: Option<String>,
    pub opener: ChannelSide,
    pub closer: Option<ChannelSide>,
    pub is_private: bool,
    pub funding_txid: String,
    pub funding_outnum: u32,
    pub total_msat: u64,
    pub final_to_us_msat: u64,
    pub close_cause: CloseCause,
    pub last_commitment_txid: Option<String>,
    pub last_stable_connection: Option<u64>,
}

impl TryFrom<pb::ListclosedchannelsClosedchannels> for ClosedChannel {
    type Error = EmberError;

    fn try_from(c: pb::ListclosedchannelsClosedchannels) -> Result<Self, EmberError> {
        use pb::listclosedchannels_closedchannels::ListclosedchannelsClosedchannelsCloseCause as W;
        Ok(Self {
            peer_id: c.peer_id.as_deref().map(hexs),
            channel_id: hexs(&c.channel_id),
            short_channel_id: c.short_channel_id,
            opener: channel_side(c.opener)?,
            closer: c.closer.map(channel_side).transpose()?,
            is_private: c.private,
            funding_txid: hexs(&c.funding_txid),
            funding_outnum: c.funding_outnum,
            total_msat: required_msat("closed channel total_msat", c.total_msat)?,
            final_to_us_msat: required_msat("closed channel final_to_us_msat", c.final_to_us_msat)?,
            close_cause: match wire::<W>("close cause", c.close_cause)? {
                W::Unknown => CloseCause::Unknown,
                W::Local => CloseCause::Local,
                W::User => CloseCause::User,
                W::Remote => CloseCause::Remote,
                W::Protocol => CloseCause::Protocol,
                W::Onchain => CloseCause::Onchain,
            },
            last_commitment_txid: c.last_commitment_txid.as_deref().map(hexs),
            last_stable_connection: c.last_stable_connection,
        })
    }
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct CreateInvoiceResult {
    pub bolt11: String,
    pub payment_hash: String,
    pub payment_secret: String,
    pub expires_at: u64,
    pub created_index: u64,
    pub warning: Option<String>,
}

impl From<pb::InvoiceResponse> for CreateInvoiceResult {
    fn from(r: pb::InvoiceResponse) -> Self {
        Self {
            bolt11: r.bolt11,
            payment_hash: hexs(&r.payment_hash),
            payment_secret: hexs(&r.payment_secret),
            expires_at: r.expires_at,
            created_index: r.created_index,
            warning: r
                .warning_capacity
                .or(r.warning_offline)
                .or(r.warning_deadends)
                .or(r.warning_private_unused)
                .or(r.warning_mpp),
        }
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct Invoice {
    pub label: String,
    pub description: Option<String>,
    pub payment_hash: String,
    pub status: InvoiceStatus,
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

impl TryFrom<pb::ListinvoicesInvoices> for Invoice {
    type Error = EmberError;

    fn try_from(i: pb::ListinvoicesInvoices) -> Result<Self, EmberError> {
        use pb::listinvoices_invoices::ListinvoicesInvoicesStatus as W;
        Ok(Self {
            label: i.label,
            description: i.description,
            payment_hash: hexs(&i.payment_hash),
            status: match wire::<W>("invoice status", i.status)? {
                W::Unpaid => InvoiceStatus::Unpaid,
                W::Paid => InvoiceStatus::Paid,
                W::Expired => InvoiceStatus::Expired,
            },
            expires_at: i.expires_at,
            amount_msat: msat_of(i.amount_msat),
            amount_received_msat: msat_of(i.amount_received_msat),
            bolt11: i.bolt11,
            bolt12: i.bolt12,
            pay_index: i.pay_index,
            paid_at: i.paid_at,
            payment_preimage: i.payment_preimage.as_deref().map(hexs),
            created_index: i.created_index,
            updated_index: i.updated_index,
        })
    }
}

impl TryFrom<pb::WaitanyinvoiceResponse> for Invoice {
    type Error = EmberError;

    fn try_from(i: pb::WaitanyinvoiceResponse) -> Result<Self, EmberError> {
        use pb::waitanyinvoice_response::WaitanyinvoiceStatus as W;
        Ok(Self {
            label: i.label,
            description: i.description,
            payment_hash: hexs(&i.payment_hash),
            // `WaitAnyInvoice` reports only paid or expired invoices.
            status: match wire::<W>("invoice status", i.status)? {
                W::Paid => InvoiceStatus::Paid,
                W::Expired => InvoiceStatus::Expired,
            },
            expires_at: i.expires_at,
            amount_msat: msat_of(i.amount_msat),
            amount_received_msat: msat_of(i.amount_received_msat),
            bolt11: i.bolt11,
            bolt12: i.bolt12,
            pay_index: i.pay_index,
            paid_at: i.paid_at,
            payment_preimage: i.payment_preimage.as_deref().map(hexs),
            created_index: i.created_index,
            updated_index: i.updated_index,
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct DecodedInvoice {
    pub kind: DecodedKind,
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
    pub offer_amount_msat: Option<u64>,
    pub invoice_amount_msat: Option<u64>,
}

impl TryFrom<pb::DecodeResponse> for DecodedInvoice {
    type Error = EmberError;

    fn try_from(r: pb::DecodeResponse) -> Result<Self, EmberError> {
        use pb::decode_response::DecodeType as W;
        Ok(Self {
            kind: match wire::<W>("decode type", r.item_type)? {
                W::Bolt12Offer => DecodedKind::Bolt12Offer,
                W::Bolt12Invoice => DecodedKind::Bolt12Invoice,
                W::Bolt12InvoiceRequest => DecodedKind::Bolt12InvoiceRequest,
                W::Bolt11Invoice => DecodedKind::Bolt11Invoice,
                W::Rune => DecodedKind::Rune,
                W::EmergencyRecover => DecodedKind::EmergencyRecover,
                W::Bolt12PayerProof => DecodedKind::Bolt12PayerProof,
            },
            valid: r.valid,
            currency: r.currency,
            amount_msat: msat_of(r.amount_msat),
            description: r.description,
            payee: r.payee.as_deref().map(hexs),
            payment_hash: r.payment_hash.as_deref().map(hexs),
            created_at: r.created_at,
            expiry: r.expiry,
            min_final_cltv_expiry: r.min_final_cltv_expiry,
            offer_description: r.offer_description,
            offer_issuer: r.offer_issuer,
            offer_amount_msat: msat_of(r.offer_amount_msat),
            invoice_amount_msat: msat_of(r.invoice_amount_msat),
        })
    }
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

/// The result of `xpay` and `xkeysend`.
#[derive(uniffi::Record, Clone, Debug)]
pub struct XpayResult {
    pub payment_preimage: String,
    pub failed_parts: u64,
    pub successful_parts: u64,
    pub amount_msat: u64,
    pub amount_sent_msat: u64,
}

impl TryFrom<pb::XpayResponse> for XpayResult {
    type Error = EmberError;

    fn try_from(r: pb::XpayResponse) -> Result<Self, EmberError> {
        Ok(Self {
            payment_preimage: hexs(&r.payment_preimage),
            failed_parts: r.failed_parts,
            successful_parts: r.successful_parts,
            amount_msat: required_msat("amount_msat", r.amount_msat)?,
            amount_sent_msat: required_msat("amount_sent_msat", r.amount_sent_msat)?,
        })
    }
}

impl TryFrom<pb::XkeysendResponse> for XpayResult {
    type Error = EmberError;

    fn try_from(r: pb::XkeysendResponse) -> Result<Self, EmberError> {
        Ok(Self {
            payment_preimage: hexs(&r.payment_preimage),
            failed_parts: r.failed_parts,
            successful_parts: r.successful_parts,
            amount_msat: required_msat("amount_msat", r.amount_msat)?,
            amount_sent_msat: required_msat("amount_sent_msat", r.amount_sent_msat)?,
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct Payment {
    pub payment_hash: String,
    pub status: PaymentStatus,
    pub destination: Option<String>,
    pub created_at: u64,
    pub completed_at: Option<u64>,
    pub label: Option<String>,
    pub bolt11: Option<String>,
    pub bolt12: Option<String>,
    pub description: Option<String>,
    pub amount_msat: Option<u64>,
    pub amount_sent_msat: u64,
    pub preimage: Option<String>,
    pub parts: Option<u64>,
    pub created_index: Option<u64>,
    pub updated_index: Option<u64>,
}

impl TryFrom<pb::ListpaysPays> for Payment {
    type Error = EmberError;

    fn try_from(p: pb::ListpaysPays) -> Result<Self, EmberError> {
        use pb::listpays_pays::ListpaysPaysStatus as W;
        Ok(Self {
            payment_hash: hexs(&p.payment_hash),
            status: match wire::<W>("payment status", p.status)? {
                W::Pending => PaymentStatus::Pending,
                W::Failed => PaymentStatus::Failed,
                W::Complete => PaymentStatus::Complete,
            },
            destination: p.destination.as_deref().map(hexs),
            created_at: p.created_at,
            completed_at: p.completed_at,
            label: p.label,
            // xpay does not persist the invoice description the way `pay`
            // does, so listpays often has none: read it from the BOLT11, as
            // light-app does. A BOLT12's description is not in the record.
            description: p
                .description
                .filter(|d| !d.is_empty())
                .or_else(|| p.bolt11.as_deref().and_then(bolt11_description)),
            bolt11: p.bolt11,
            bolt12: p.bolt12,
            amount_msat: msat_of(p.amount_msat),
            amount_sent_msat: required_msat("amount_sent_msat", p.amount_sent_msat)?,
            preimage: p.preimage.as_deref().map(hexs),
            parts: p.number_of_parts,
            created_index: p.created_index,
            updated_index: p.updated_index,
        })
    }
}

/// The direct (not hashed) description tag of a BOLT11, when it has a
/// non-empty one. Read from the data part alone, whatever the network prefix:
/// `Bolt11Invoice`'s parser rejects the Liquid ones (`lnex`, `lntex`, `lnert`).
/// The node paid it, so the signature is not checked again.
fn bolt11_description(bolt11: &str) -> Option<String> {
    use bech32::Fe32IterExt;
    use bech32::primitives::decode::CheckedHrpstring;
    use lightning_invoice::Bolt11Bech32;

    /// The timestamp, then the tagged fields, then 65 signature bytes.
    const TIMESTAMP_LEN: usize = 7;
    const SIGNATURE_LEN: usize = 104;
    /// The `d` tag.
    const DESCRIPTION_TAG: u8 = 13;

    let parsed = CheckedHrpstring::new::<Bolt11Bech32>(bolt11).ok()?;
    let data: Vec<_> = parsed.fe32_iter::<&mut dyn Iterator<Item = u8>>().collect();
    let mut fields = data.get(TIMESTAMP_LEN..data.len().checked_sub(SIGNATURE_LEN)?)?;

    // Each field: a 5-bit tag, a 10-bit length in 5-bit values, the value.
    while let [tag, high, low, rest @ ..] = fields {
        let len = usize::from(high.to_u8()) * 32 + usize::from(low.to_u8());
        let value = rest.get(..len)?;
        if tag.to_u8() == DESCRIPTION_TAG {
            let bytes: Vec<u8> = value.iter().copied().fes_to_bytes().collect();
            return String::from_utf8(bytes).ok().filter(|d| !d.is_empty());
        }
        fields = &rest[len..];
    }
    None
}

/// The asset a datastore note records for one payment hash.
#[derive(uniffi::Record, Clone, Debug)]
pub struct NotedAsset {
    pub payment_hash: String,
    /// `lbtc` or an issued asset id.
    pub asset: String,
}

// ---------------------------------------------------------------------------
// History and routes
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct NodeWalletTxInput {
    pub txid: String,
    pub index: u32,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct NodeWalletTxOutput {
    pub index: u32,
    pub amount_msat: u64,
    /// An empty script marks the explicit Liquid fee output.
    pub is_fee: bool,
}

/// A transaction of the node's on-chain (CLN) wallet.
#[derive(uniffi::Record, Clone, Debug)]
pub struct NodeWalletTx {
    pub txid: String,
    /// 0 while unconfirmed.
    pub blockheight: u32,
    pub inputs: Vec<NodeWalletTxInput>,
    pub outputs: Vec<NodeWalletTxOutput>,
}

impl TryFrom<pb::ListtransactionsTransactions> for NodeWalletTx {
    type Error = EmberError;

    fn try_from(t: pb::ListtransactionsTransactions) -> Result<Self, EmberError> {
        Ok(Self {
            txid: hexs(&t.hash),
            blockheight: t.blockheight,
            inputs: t
                .inputs
                .iter()
                .map(|i| NodeWalletTxInput {
                    txid: hexs(&i.txid),
                    index: i.index,
                })
                .collect(),
            outputs: t
                .outputs
                .into_iter()
                .map(|o| {
                    Ok(NodeWalletTxOutput {
                        index: o.index,
                        amount_msat: required_msat("output amount_msat", o.amount_msat)?,
                        is_fee: o.script_pub_key.is_empty(),
                    })
                })
                .collect::<Result<_, EmberError>>()?,
        })
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct RouteHop {
    pub short_channel_id_dir: String,
    pub node_id_out: Option<String>,
    /// The amount entering this hop, downstream fees included.
    pub amount_in_msat: Option<u64>,
    pub cltv_out: Option<u32>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct Route {
    pub probability_ppm: u64,
    /// The amount this part delivers.
    pub amount_msat: u64,
    pub final_cltv: u32,
    pub path: Vec<RouteHop>,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct RoutesResult {
    pub probability_ppm: u64,
    pub routes: Vec<Route>,
}

impl TryFrom<pb::GetroutesResponse> for RoutesResult {
    type Error = EmberError;

    fn try_from(r: pb::GetroutesResponse) -> Result<Self, EmberError> {
        Ok(Self {
            probability_ppm: r.probability_ppm,
            routes: r
                .routes
                .into_iter()
                .map(|route| {
                    Ok(Route {
                        probability_ppm: route.probability_ppm,
                        amount_msat: required_msat("route amount_msat", route.amount_msat)?,
                        final_cltv: route.final_cltv,
                        path: route
                            .path
                            .into_iter()
                            .map(|h| RouteHop {
                                short_channel_id_dir: h.short_channel_id_dir,
                                node_id_out: h.node_id_out.as_deref().map(hexs),
                                amount_in_msat: msat_of(h.amount_in_msat),
                                cltv_out: h.cltv_out,
                            })
                            .collect(),
                    })
                })
                .collect::<Result<_, EmberError>>()?,
        })
    }
}

// ---------------------------------------------------------------------------
// Backup and messages
// ---------------------------------------------------------------------------

#[derive(uniffi::Record, Clone, Debug)]
pub struct EmergencyRecoverData {
    pub filedata: Vec<u8>,
    pub can_create_penalty: Option<bool>,
    pub backed_up_channel_ids: Vec<String>,
}

impl From<pb::GetemergencyrecoverdataResponse> for EmergencyRecoverData {
    fn from(r: pb::GetemergencyrecoverdataResponse) -> Self {
        Self {
            filedata: r.filedata,
            can_create_penalty: r.can_create_penalty,
            backed_up_channel_ids: r.backed_up_channel_ids.iter().map(|id| hexs(id)).collect(),
        }
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct SignedMessage {
    pub signature: String,
    pub recid: String,
    pub zbase: String,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct MessageCheck {
    pub verified: bool,
    pub pubkey: String,
}

// ---------------------------------------------------------------------------
// Assets (ember's Assets service)
// ---------------------------------------------------------------------------

/// `rate_ppm` msat of `from_asset` per 1,000,000 msat of the asset, plus
/// `fee_base_msat` per swap.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetPrice {
    pub from_asset: String,
    pub rate_ppm: u64,
    pub fee_base_msat: u64,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetInfo {
    /// `lbtc` or an issued asset id.
    pub id: String,
    pub symbol: String,
    pub name: String,
    /// Decimal places of one unit; `None` when ember does not say.
    pub precision: Option<u32>,
    pub price: Option<AssetPrice>,
}

impl From<assets_pb::Asset> for AssetInfo {
    fn from(a: assets_pb::Asset) -> Self {
        Self {
            id: a.id,
            symbol: a.symbol,
            name: a.name,
            precision: a.precision,
            price: a.price.map(|p| AssetPrice {
                from_asset: p.from_asset,
                rate_ppm: p.rate_ppm,
                fee_base_msat: p.fee_base_msat,
            }),
        }
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetInvoiceResult {
    /// The string to share: BOLT11 has no asset field.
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

/// An estimate from the node's local pricing, not a binding price.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetQuote {
    pub from_asset: String,
    pub rate_ppm: u64,
    pub fee_base_msat: u64,
    pub tiers: Vec<AssetQuoteTier>,
}

impl From<assets_pb::QuoteAssetInvoiceResponse> for AssetQuote {
    fn from(r: assets_pb::QuoteAssetInvoiceResponse) -> Self {
        Self {
            from_asset: r.from_asset,
            rate_ppm: r.rate_ppm,
            fee_base_msat: r.fee_base_msat,
            tiers: r
                .tiers
                .into_iter()
                .map(|t| AssetQuoteTier {
                    name: t.name,
                    rate_ppm: t.rate_ppm,
                    from_amount_msat: t.from_amount_msat,
                })
                .collect(),
        }
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct PayAssetInvoiceResult {
    pub payment_preimage: String,
    /// The plugin's status text (an open set).
    pub status: String,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetBalance {
    /// `lbtc` for ordinary L-BTC channels, else the asset id.
    pub asset: String,
    pub channel_balance_msat: u64,
    /// In the asset wallet; always 0 for `lbtc` (see `list_funds`).
    pub onchain_balance_msat: u64,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetBalances {
    pub balances: Vec<AssetBalance>,
    /// The asset wallet's L-BTC, which pays its on-chain fees.
    pub asset_wallet_lbtc_msat: u64,
}

impl From<assets_pb::GetAssetBalancesResponse> for AssetBalances {
    fn from(r: assets_pb::GetAssetBalancesResponse) -> Self {
        Self {
            balances: r
                .balances
                .into_iter()
                .map(|b| AssetBalance {
                    asset: b.asset,
                    channel_balance_msat: b.channel_balance_msat,
                    onchain_balance_msat: b.onchain_balance_msat,
                })
                .collect(),
            asset_wallet_lbtc_msat: r.asset_wallet_lbtc_msat,
        }
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetUtxo {
    pub txid: String,
    pub vout: u32,
    pub asset: String,
    pub amount_msat: u64,
    pub address: String,
    /// 0 while unconfirmed.
    pub confirmations: u32,
}

impl From<assets_pb::AssetUtxo> for AssetUtxo {
    fn from(u: assets_pb::AssetUtxo) -> Self {
        Self {
            txid: u.txid,
            vout: u.vout,
            asset: u.asset,
            amount_msat: u.amount_msat,
            address: u.address,
            confirmations: u.confirmations,
        }
    }
}

/// The net change of one asset in an asset-wallet transaction (signed).
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetTxAmount {
    pub asset: String,
    pub amount_msat: i64,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetTxOutput {
    pub asset: String,
    pub amount_msat: i64,
    pub address: String,
}

/// A transaction of the node's on-chain asset wallet.
#[derive(uniffi::Record, Clone, Debug)]
pub struct AssetWalletTx {
    pub txid: String,
    /// 0 while unconfirmed.
    pub blockheight: u32,
    pub time: u64,
    pub amounts: Vec<AssetTxAmount>,
    pub fee_msat: u64,
    pub outputs: Vec<AssetTxOutput>,
}

impl From<assets_pb::AssetWalletTx> for AssetWalletTx {
    fn from(t: assets_pb::AssetWalletTx) -> Self {
        Self {
            txid: t.txid,
            blockheight: t.blockheight,
            time: t.time,
            amounts: t
                .amounts
                .into_iter()
                .map(|a| AssetTxAmount {
                    asset: a.asset,
                    amount_msat: a.amount_msat,
                })
                .collect(),
            fee_msat: t.fee_msat,
            outputs: t
                .outputs
                .into_iter()
                .map(|o| AssetTxOutput {
                    asset: o.asset,
                    amount_msat: o.amount_msat,
                    address: o.address,
                })
                .collect(),
        }
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct OpenAssetChannelResult {
    pub txid: String,
    pub channel_id: String,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct SwapService {
    pub node_id: String,
    pub addr: String,
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct FaucetInfo {
    /// `false` when there is no faucet for the asset.
    pub enabled: bool,
    pub amount_msat: u64,
    pub balance_msat: Option<u64>,
    pub interval_secs: u64,
    /// Unix time this node may claim again; 0 = now.
    pub next_claim_at: u64,
    pub unlimited: bool,
}

impl From<assets_pb::GetFaucetResponse> for FaucetInfo {
    fn from(f: assets_pb::GetFaucetResponse) -> Self {
        Self {
            enabled: f.enabled,
            amount_msat: f.amount_msat,
            balance_msat: f.balance_msat,
            interval_secs: f.interval_secs,
            next_claim_at: f.next_claim_at,
            unlimited: f.unlimited,
        }
    }
}

#[derive(uniffi::Record, Clone, Debug)]
pub struct FaucetClaim {
    pub txid: String,
    pub amount_msat: u64,
    pub address: String,
    pub next_claim_at: u64,
}

impl From<assets_pb::ClaimFaucetResponse> for FaucetClaim {
    fn from(c: assets_pb::ClaimFaucetResponse) -> Self {
        Self {
            txid: c.txid,
            amount_msat: c.amount_msat,
            address: c.address,
            next_claim_at: c.next_claim_at,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mirrors_every_cln_channel_state() {
        let states: Vec<ChannelState> = (0..=14).map(|v| channel_state(v).unwrap()).collect();
        assert_eq!(
            states,
            [
                ChannelState::Openingd,
                ChannelState::ChanneldAwaitingLockin,
                ChannelState::ChanneldNormal,
                ChannelState::ChanneldShuttingDown,
                ChannelState::ClosingdSigexchange,
                ChannelState::ClosingdComplete,
                ChannelState::AwaitingUnilateral,
                ChannelState::FundingSpendSeen,
                ChannelState::Onchain,
                ChannelState::DualopendOpenInit,
                ChannelState::DualopendAwaitingLockin,
                ChannelState::ChanneldAwaitingSplice,
                ChannelState::DualopendOpenCommitted,
                ChannelState::DualopendOpenCommittReady,
                ChannelState::Closed,
            ]
        );
    }

    #[test]
    fn rejects_enum_values_the_protos_do_not_define() {
        assert!(matches!(
            channel_state(15),
            Err(EmberError::Internal { .. })
        ));
        assert!(matches!(channel_side(-1), Err(EmberError::Internal { .. })));
        assert!(matches!(
            NodePhase::from_wire(42),
            Err(EmberError::Internal { .. })
        ));
    }

    #[test]
    fn maps_node_phases() {
        assert_eq!(NodePhase::from_wire(0).unwrap(), NodePhase::Unspecified);
        assert_eq!(NodePhase::from_wire(1).unwrap(), NodePhase::Provisioning);
        assert_eq!(NodePhase::from_wire(2).unwrap(), NodePhase::Running);
        assert_eq!(NodePhase::from_wire(3).unwrap(), NodePhase::Stopped);
        assert_eq!(NodePhase::from_wire(4).unwrap(), NodePhase::Failed);
        assert_eq!(NodePhase::from_wire(5).unwrap(), NodePhase::Deleting);
    }

    #[test]
    fn maps_listpays_status_in_its_own_order() {
        let pay = |status| pb::ListpaysPays {
            status,
            amount_sent_msat: Some(amount(1)),
            ..Default::default()
        };
        let status = |value| Payment::try_from(pay(value)).unwrap().status;
        assert_eq!(status(0), PaymentStatus::Pending);
        assert_eq!(status(1), PaymentStatus::Failed);
        assert_eq!(status(2), PaymentStatus::Complete);
    }

    #[test]
    fn carries_bolt12_offer_fields_of_a_decode() {
        let response = pb::DecodeResponse {
            item_type: pb::decode_response::DecodeType::Bolt12Invoice as i32,
            valid: true,
            offer_description: Some("coffee".into()),
            offer_issuer: Some("shop".into()),
            offer_amount_msat: Some(amount(5_000)),
            invoice_amount_msat: Some(amount(6_000)),
            ..Default::default()
        };
        let decoded = DecodedInvoice::try_from(response).unwrap();
        assert_eq!(decoded.kind, DecodedKind::Bolt12Invoice);
        assert_eq!(decoded.offer_description.as_deref(), Some("coffee"));
        assert_eq!(decoded.offer_issuer.as_deref(), Some("shop"));
        assert_eq!(decoded.offer_amount_msat, Some(5_000));
        assert_eq!(decoded.invoice_amount_msat, Some(6_000));
        assert_eq!(decoded.amount_msat, None);
    }

    #[test]
    fn carries_the_bolt12_string_of_invoices_and_payments() {
        let invoice = pb::ListinvoicesInvoices {
            bolt12: Some("lni1".into()),
            ..Default::default()
        };
        assert_eq!(
            Invoice::try_from(invoice).unwrap().bolt12.as_deref(),
            Some("lni1")
        );
        let pay = pb::ListpaysPays {
            bolt12: Some("lni1".into()),
            amount_sent_msat: Some(amount(1)),
            ..Default::default()
        };
        let payment = Payment::try_from(pay).unwrap();
        assert_eq!(payment.bolt12.as_deref(), Some("lni1"));
        assert_eq!(payment.bolt11, None);
    }

    /// BOLT11 spec test vector: "1 cup coffee", 250,000 sat.
    const COFFEE_BOLT11: &str = "lnbc2500u1pvjluezsp5zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zygspp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpu9qrsgquk0rl77nj30yxdy8j9vdx85fkpmdla2087ne0xh8nhedh8w27kyke0lp53ut353s06fv3qfegext0eh0ymjpf39tuven09sam30g4vgpfna3rh";

    fn paid(description: Option<&str>, bolt11: Option<&str>) -> Payment {
        Payment::try_from(pb::ListpaysPays {
            description: description.map(Into::into),
            bolt11: bolt11.map(Into::into),
            amount_sent_msat: Some(amount(1)),
            ..Default::default()
        })
        .unwrap()
    }

    #[test]
    fn reads_a_payments_description_from_its_bolt11_when_cln_has_none() {
        let description = |d, b| paid(d, b).description;
        assert_eq!(
            description(None, Some(COFFEE_BOLT11)).as_deref(),
            Some("1 cup coffee")
        );
        assert_eq!(
            description(Some(""), Some(COFFEE_BOLT11)).as_deref(),
            Some("1 cup coffee")
        );
        assert_eq!(
            description(Some("tea"), Some(COFFEE_BOLT11)).as_deref(),
            Some("tea")
        );
        assert_eq!(description(None, Some("lnbc1garbage")), None);
        assert_eq!(description(None, None), None);
    }

    /// A BOLT11 signed for `hrp` (any network prefix), built as a node would.
    fn signed_invoice(hrp: &str, description: &str) -> String {
        use bech32::primitives::decode::CheckedHrpstring;
        use bech32::{ByteIterExt, Fe32, Fe32IterExt, Hrp};
        use bitcoin_hashes::{Hash, sha256};
        use lightning_invoice::{Bolt11Bech32, Currency, InvoiceBuilder, PaymentSecret};
        use secp256k1::{Message, Secp256k1, SecretKey};

        let secp = Secp256k1::new();
        let key = SecretKey::from_slice(&[0x11; 32]).unwrap();
        // The data part as for any network; the prefix is ours.
        let invoice = InvoiceBuilder::new(Currency::Regtest)
            .description(description.into())
            .payment_hash(sha256::Hash::hash(b"preimage"))
            .payment_secret(PaymentSecret([7; 32]))
            .duration_since_epoch(std::time::Duration::from_secs(1_700_000_000))
            .min_final_cltv_expiry_delta(144)
            .amount_milli_satoshis(1_000_000)
            .build_signed(|hash| secp.sign_ecdsa_recoverable(hash, &key))
            .unwrap();
        // Its data part without the signature, made anew for our prefix.
        let encoded = invoice.to_string();
        let parsed = CheckedHrpstring::new::<Bolt11Bech32>(&encoded).unwrap();
        let mut data: Vec<Fe32> = parsed.fe32_iter::<&mut dyn Iterator<Item = u8>>().collect();
        data.truncate(data.len() - 104);
        // BOLT11 signs the prefix bytes and the data padded to whole bytes.
        let mut padded = data.clone();
        let overhang = (padded.len() * 5) % 8;
        if overhang > 0 {
            padded.push(Fe32::Q);
            if overhang < 3 {
                padded.push(Fe32::Q);
            }
        }
        let mut preimage = hrp.as_bytes().to_vec();
        preimage.extend(padded.into_iter().fes_to_bytes());
        let digest = sha256::Hash::hash(&preimage).to_byte_array();
        let (recovery, compact) = secp
            .sign_ecdsa_recoverable(&Message::from_digest(digest), &key)
            .serialize_compact();
        let signature = compact
            .into_iter()
            .chain([recovery.to_i32() as u8])
            .bytes_to_fes();
        data.into_iter()
            .chain(signature)
            .with_checksum::<Bolt11Bech32>(&Hrp::parse(hrp).unwrap())
            .chars()
            .collect()
    }

    #[test]
    fn reads_the_description_of_a_liquid_bolt11() {
        // Signed as a node signs: with a Bitcoin prefix the full parser takes it.
        assert!(
            signed_invoice("lnbcrt10u", "1 cup coffee")
                .parse::<lightning_invoice::Bolt11Invoice>()
                .is_ok()
        );
        for hrp in ["lnex10u", "lntex10u", "lnert10u"] {
            let invoice = signed_invoice(hrp, "1 cup coffee");
            assert!(
                invoice.parse::<lightning_invoice::Bolt11Invoice>().is_err(),
                "{hrp}: the Bitcoin-only parser must not be what reads it",
            );
            assert_eq!(
                paid(None, Some(&invoice)).description.as_deref(),
                Some("1 cup coffee"),
                "{hrp}",
            );
        }
        assert_eq!(
            paid(None, Some(&signed_invoice("lnex10u", ""))).description,
            None
        );
    }

    #[test]
    fn lists_the_announced_addresses_with_a_host() {
        let address = |address: Option<&str>, port| pb::GetinfoAddress {
            address: address.map(Into::into),
            port,
            ..Default::default()
        };
        let response = pb::GetinfoResponse {
            address: vec![
                address(Some("203.0.113.7"), 9735),
                address(None, 9736),
                address(Some("node.example"), 9737),
            ],
            fees_collected_msat: Some(amount(0)),
            ..Default::default()
        };
        assert_eq!(
            NodeInfo::try_from(response).unwrap().addresses,
            ["203.0.113.7:9735", "node.example:9737"]
        );
    }

    #[test]
    fn fails_on_a_missing_required_amount() {
        let response = pb::XpayResponse {
            amount_msat: Some(amount(1_000)),
            amount_sent_msat: None,
            ..Default::default()
        };
        assert!(matches!(
            XpayResult::try_from(response),
            Err(EmberError::Internal { .. })
        ));
    }

    #[test]
    fn keeps_optional_amounts_absent() {
        let channel = pb::ListpeerchannelsChannels {
            state: pb::ChannelState::ChanneldNormal as i32,
            ..Default::default()
        };
        let channel = PeerChannel::try_from(channel).unwrap();
        assert_eq!(channel.to_us_msat, None);
        assert_eq!(channel.state, ChannelState::ChanneldNormal);
        assert_eq!(channel.opener, ChannelSide::Local);
    }

    #[test]
    fn parses_feerates() {
        use pb::feerate::Style;
        assert_eq!(
            parse_feerate("Normal").unwrap().style,
            Some(Style::Normal(true))
        );
        assert_eq!(
            parse_feerate("253perkw").unwrap().style,
            Some(Style::Perkw(253))
        );
        assert_eq!(
            parse_feerate("1000perkb").unwrap().style,
            Some(Style::Perkb(1000))
        );
        assert!(matches!(
            parse_feerate("fast"),
            Err(EmberError::InvalidArgument { .. })
        ));
        assert!(matches!(
            parse_feerate("xperkb"),
            Err(EmberError::InvalidArgument { .. })
        ));
    }

    #[test]
    fn sends_sat_amounts_in_sat() {
        use pb::amount_sat_or_all::Value;
        assert_eq!(
            SatAmount::Sat { sat: 21 }.to_pb().value,
            Some(Value::AmountSat(pb::AmountSat { sat: 21 }))
        );
        assert_eq!(SatAmount::All.to_pb().value, Some(Value::All(true)));
    }

    #[test]
    fn sends_the_proto_values_of_request_enums() {
        assert_eq!(NodeAddressKind::Bech32.to_pb(), 0);
        assert_eq!(NodeAddressKind::All.to_pb(), 2);
        assert_eq!(NodeAddressKind::P2tr.to_pb(), 3);
        assert_eq!(ListIndex::Updated.to_invoices_pb(), 1);
        assert_eq!(ListIndex::Updated.to_pays_pb(), 1);
    }
}
