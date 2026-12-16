use ember_client::EmberClient;
use ember_client::node::ClnClient;
use ember_client::pb::cln as pb;

use super::error::EmberError;
use super::records::{
    AssetBalances, AssetInfo, AssetInvoiceResult, AssetQuote, AssetUtxo, AssetWalletTx,
    CloseChannelResult, ClosedChannel, ConnectPeerResult, CreateInvoiceParams, CreateInvoiceResult,
    DecodedInvoice, EmergencyRecoverData, FaucetClaim, FaucetInfo, Feerates, FundChannelResult,
    Funds, GetRoutesParams, Invoice, KeysendParams, ListIndex, MessageCheck, NewAddressResult,
    NodeAddressKind, NodeInfo, NodePhase, NodeSummary, NodeWalletTx, NotedAsset, NotedAssetKind,
    OpenAssetChannelResult, PayAssetInvoiceResult, Payment, PeerChannel, RoutesResult, SatAmount,
    SignedMessage, SwapService, WithdrawResult, XpayParams, XpayResult, amount, decode_hex,
    optional_feerate, required,
};
use wallet_native_runtime as runtime;

/// A connection to ember authenticated with one node's device identity.
///
/// Every call goes over the one shared connection and runs on the crate
/// runtime. Cancelling a call on the JS side stops the waiting only: the
/// gRPC call still runs to completion.
#[derive(uniffi::Object)]
pub struct EmberNode {
    client: EmberClient,
}

impl EmberNode {
    pub(super) fn new(client: EmberClient) -> Self {
        Self { client }
    }

    fn cln(&self) -> ClnClient {
        self.client.node_client()
    }
}

#[uniffi::export]
impl EmberNode {
    // -- Scheduler ---------------------------------------------------------

    /// The node's phase from `GetNodeInfo`. Wakes a stopped node: ember
    /// scales it up and reports `Provisioning`.
    pub async fn node_phase(&self) -> Result<NodePhase, EmberError> {
        let scheduler = self.client.scheduler();
        let info = runtime::spawn(async move { scheduler.node_info().await }).await?;
        NodePhase::from_wire(required("node", info.node)?.phase)
    }

    /// The node's stored summary from `ListNodes`. Does not wake the node.
    pub async fn node_summary(&self) -> Result<Option<NodeSummary>, EmberError> {
        let scheduler = self.client.scheduler();
        let response = runtime::spawn(async move { scheduler.list_nodes().await }).await?;
        response
            .nodes
            .into_iter()
            .next()
            .map(NodeSummary::try_from)
            .transpose()
    }

    /// Deletes the node. ember does not check its balances.
    pub async fn delete_node(&self) -> Result<(), EmberError> {
        let scheduler = self.client.scheduler();
        runtime::spawn(async move { scheduler.delete_node().await }).await?;
        Ok(())
    }

    // -- Node: info and config ---------------------------------------------

    pub async fn get_info(&self) -> Result<NodeInfo, EmberError> {
        let mut cln = self.cln();
        let response =
            runtime::spawn(async move { cln.getinfo(pb::GetinfoRequest::default()).await }).await?;
        NodeInfo::try_from(response.into_inner())
    }

    /// CLN's `min-emergency-msat`: the on-chain reserve the node keeps for
    /// anchor fees. `None` when the node does not report it.
    pub async fn min_emergency_msat(&self) -> Result<Option<u64>, EmberError> {
        let mut cln = self.cln();
        let request = pb::ListconfigsRequest {
            config: Some("min-emergency-msat".to_string()),
        };
        let response = runtime::spawn(async move { cln.list_configs(request).await }).await?;
        response
            .into_inner()
            .configs
            .and_then(|configs| configs.min_emergency_msat)
            .map(|config| required("min-emergency-msat value_msat", config.value_msat))
            .transpose()
            .map(|value| value.map(|amount| amount.msat))
    }

    /// CLN's feerates per 1000 virtual bytes.
    pub async fn feerates(&self) -> Result<Feerates, EmberError> {
        let mut cln = self.cln();
        let request = pb::FeeratesRequest {
            style: pb::feerates_request::FeeratesStyle::Perkb as i32,
        };
        let response = runtime::spawn(async move { cln.feerates(request).await }).await?;
        Ok(response.into_inner().into())
    }

    // -- Node: funds and addresses -----------------------------------------

    /// The node's on-chain outputs (spent ones too when `spent`) and the
    /// funds in its channels.
    pub async fn list_funds(&self, spent: bool) -> Result<Funds, EmberError> {
        let mut cln = self.cln();
        let request = pb::ListfundsRequest { spent: Some(spent) };
        let response = runtime::spawn(async move { cln.list_funds(request).await }).await?;
        Funds::try_from(response.into_inner())
    }

    /// A fresh address of the node's on-chain (L-BTC) wallet.
    pub async fn new_address(&self, kind: NodeAddressKind) -> Result<NewAddressResult, EmberError> {
        let mut cln = self.cln();
        let request = pb::NewaddrRequest {
            addresstype: Some(kind.to_pb()),
        };
        let response = runtime::spawn(async move { cln.new_addr(request).await })
            .await?
            .into_inner();
        Ok(NewAddressResult {
            bech32: response.bech32,
            p2tr: response.p2tr,
        })
    }

    /// Sends L-BTC from the node's on-chain wallet. `feerate`: `slow` |
    /// `normal` | `urgent` | `<n>perkw` | `<n>perkb`.
    pub async fn withdraw(
        &self,
        destination: String,
        amount: SatAmount,
        feerate: Option<String>,
    ) -> Result<WithdrawResult, EmberError> {
        let mut cln = self.cln();
        let request = pb::WithdrawRequest {
            destination,
            satoshi: Some(amount.to_pb()),
            feerate: optional_feerate(feerate)?,
            ..Default::default()
        };
        let response = runtime::spawn(async move { cln.withdraw(request).await })
            .await?
            .into_inner();
        Ok(WithdrawResult {
            txid: hex::encode(&response.txid),
            tx: hex::encode(&response.tx),
            psbt: response.psbt,
        })
    }

    // -- Node: channels ----------------------------------------------------

    /// Connects to a peer (`id`, optionally at `host:port`).
    pub async fn connect_peer(
        &self,
        id: String,
        host: Option<String>,
        port: Option<u32>,
    ) -> Result<ConnectPeerResult, EmberError> {
        let mut cln = self.cln();
        let request = pb::ConnectRequest { id, host, port };
        let response = runtime::spawn(async move { cln.connect_peer(request).await }).await?;
        ConnectPeerResult::try_from(response.into_inner())
    }

    /// Opens an L-BTC channel to a connected peer, funded from the node's
    /// on-chain wallet. CLN dual-funds it when both sides support it.
    pub async fn fund_channel(
        &self,
        peer_id: String,
        amount: SatAmount,
        announce: bool,
        minconf: Option<u32>,
        feerate: Option<String>,
    ) -> Result<FundChannelResult, EmberError> {
        let mut cln = self.cln();
        let request = pb::FundchannelRequest {
            id: decode_hex("peer id", &peer_id)?,
            amount: Some(amount.to_pb()),
            announce: Some(announce),
            minconf,
            feerate: optional_feerate(feerate)?,
            ..Default::default()
        };
        let response = runtime::spawn(async move { cln.fund_channel(request).await })
            .await?
            .into_inner();
        Ok(FundChannelResult {
            txid: hex::encode(&response.txid),
            outnum: response.outnum,
            channel_id: hex::encode(&response.channel_id),
            mindepth: response.mindepth,
        })
    }

    /// Closes a channel (channel id, short channel id or peer id),
    /// cooperatively first.
    pub async fn close_channel(&self, id: String) -> Result<CloseChannelResult, EmberError> {
        let mut cln = self.cln();
        let request = pb::CloseRequest {
            id,
            ..Default::default()
        };
        let response = runtime::spawn(async move { cln.close(request).await }).await?;
        CloseChannelResult::try_from(response.into_inner())
    }

    pub async fn list_peer_channels(&self) -> Result<Vec<PeerChannel>, EmberError> {
        let mut cln = self.cln();
        let response = runtime::spawn(async move {
            cln.list_peer_channels(pb::ListpeerchannelsRequest::default())
                .await
        })
        .await?;
        response
            .into_inner()
            .channels
            .into_iter()
            .map(PeerChannel::try_from)
            .collect()
    }

    pub async fn list_closed_channels(&self) -> Result<Vec<ClosedChannel>, EmberError> {
        let mut cln = self.cln();
        let response = runtime::spawn(async move {
            cln.list_closed_channels(pb::ListclosedchannelsRequest::default())
                .await
        })
        .await?;
        response
            .into_inner()
            .closedchannels
            .into_iter()
            .map(ClosedChannel::try_from)
            .collect()
    }

    /// The gossip alias of node `id`; `None` when unknown or empty.
    pub async fn list_node_alias(&self, id: String) -> Result<Option<String>, EmberError> {
        let mut cln = self.cln();
        let request = pb::ListnodesRequest {
            id: Some(decode_hex("node id", &id)?),
        };
        let response = runtime::spawn(async move { cln.list_nodes(request).await }).await?;
        Ok(response
            .into_inner()
            .nodes
            .into_iter()
            .next()
            .and_then(|node| node.alias)
            .filter(|alias| !alias.trim().is_empty()))
    }

    // -- Node: invoices ----------------------------------------------------

    pub async fn create_invoice(
        &self,
        params: CreateInvoiceParams,
    ) -> Result<CreateInvoiceResult, EmberError> {
        use pb::amount_or_any::Value;
        let preimage = params
            .preimage_hex
            .as_deref()
            .map(|preimage| decode_hex("preimage", preimage))
            .transpose()?;
        let request = pb::InvoiceRequest {
            amount_msat: Some(pb::AmountOrAny {
                value: Some(match params.amount_msat {
                    Some(msat) => Value::Amount(amount(msat)),
                    None => Value::Any(true),
                }),
            }),
            description: params.description,
            label: params.label,
            expiry: params.expiry_secs,
            fallbacks: params.fallbacks,
            preimage,
            cltv: params.cltv,
            deschashonly: params.deschashonly,
            exposeprivatechannels: params.exposeprivatechannels,
        };
        let mut cln = self.cln();
        let response = runtime::spawn(async move { cln.invoice(request).await }).await?;
        Ok(response.into_inner().into())
    }

    /// This node's invoices, optionally one `payment_hash`, paged by `index`.
    pub async fn list_invoices(
        &self,
        payment_hash: Option<String>,
        index: Option<ListIndex>,
        start: Option<u64>,
        limit: Option<u32>,
    ) -> Result<Vec<Invoice>, EmberError> {
        let request = pb::ListinvoicesRequest {
            payment_hash: payment_hash
                .as_deref()
                .map(|hash| decode_hex("payment hash", hash))
                .transpose()?,
            index: index.map(ListIndex::to_invoices_pb),
            start,
            limit,
            ..Default::default()
        };
        let mut cln = self.cln();
        let response = runtime::spawn(async move { cln.list_invoices(request).await }).await?;
        response
            .into_inner()
            .invoices
            .into_iter()
            .map(Invoice::try_from)
            .collect()
    }

    /// Waits for the next invoice paid after `lastpay_index` (`None`: any),
    /// for at most `timeout_secs`. A timeout fails the call.
    pub async fn wait_any_invoice(
        &self,
        lastpay_index: Option<u64>,
        timeout_secs: u64,
    ) -> Result<Invoice, EmberError> {
        let request = pb::WaitanyinvoiceRequest {
            lastpay_index,
            timeout: Some(timeout_secs),
        };
        let mut cln = self.cln();
        let response = runtime::spawn(async move { cln.wait_any_invoice(request).await }).await?;
        Invoice::try_from(response.into_inner())
    }

    /// Decodes a BOLT11 or BOLT12 string with the node.
    pub async fn decode(&self, invstring: String) -> Result<DecodedInvoice, EmberError> {
        let mut cln = self.cln();
        let request = pb::DecodeRequest { string: invstring };
        let response = runtime::spawn(async move { cln.decode(request).await }).await?;
        DecodedInvoice::try_from(response.into_inner())
    }

    // -- Node: payments ----------------------------------------------------

    pub async fn xpay(&self, params: XpayParams) -> Result<XpayResult, EmberError> {
        let request = pb::XpayRequest {
            invstring: params.invstring,
            amount_msat: params.amount_msat.map(amount),
            maxfee: params.maxfee_msat.map(amount),
            layers: params.layers,
            retry_for: params.retry_for,
            partial_msat: params.partial_msat.map(amount),
            maxdelay: params.maxdelay,
            ..Default::default()
        };
        let mut cln = self.cln();
        let response = runtime::spawn(async move { cln.xpay(request).await }).await?;
        XpayResult::try_from(response.into_inner())
    }

    /// This node's payments, optionally one `payment_hash`, paged by `index`.
    pub async fn list_pays(
        &self,
        payment_hash: Option<String>,
        index: Option<ListIndex>,
        start: Option<u64>,
        limit: Option<u32>,
    ) -> Result<Vec<Payment>, EmberError> {
        let request = pb::ListpaysRequest {
            payment_hash: payment_hash
                .as_deref()
                .map(|hash| decode_hex("payment hash", hash))
                .transpose()?,
            index: index.map(ListIndex::to_pays_pb),
            start,
            limit,
            ..Default::default()
        };
        let mut cln = self.cln();
        let response = runtime::spawn(async move { cln.list_pays(request).await }).await?;
        response
            .into_inner()
            .pays
            .into_iter()
            .map(Payment::try_from)
            .collect()
    }

    /// The assets the asset plugins noted for invoices or payments, by
    /// payment hash (`assetchan/<kind>/<hash>` in the datastore).
    pub async fn datastore_assets(
        &self,
        kind: NotedAssetKind,
    ) -> Result<Vec<NotedAsset>, EmberError> {
        let mut cln = self.cln();
        let request = pb::ListdatastoreRequest {
            key: vec!["assetchan".to_string(), kind.key().to_string()],
        };
        let response = runtime::spawn(async move { cln.list_datastore(request).await }).await?;
        Ok(response
            .into_inner()
            .datastore
            .into_iter()
            .filter_map(|entry| {
                let [_, _, payment_hash] = <[String; 3]>::try_from(entry.key).ok()?;
                Some(NotedAsset {
                    payment_hash,
                    asset: entry.string?,
                })
            })
            .collect())
    }

    // -- Node: history and routes ------------------------------------------

    /// The node's on-chain wallet transactions, in the node's order.
    pub async fn list_transactions(&self) -> Result<Vec<NodeWalletTx>, EmberError> {
        let mut cln = self.cln();
        let response =
            runtime::spawn(
                async move { cln.list_transactions(pb::ListtransactionsRequest {}).await },
            )
            .await?;
        response
            .into_inner()
            .transactions
            .into_iter()
            .map(NodeWalletTx::try_from)
            .collect()
    }

    /// Routes for a payment, without paying (askrene `getroutes`).
    pub async fn get_routes(&self, params: GetRoutesParams) -> Result<RoutesResult, EmberError> {
        let destination = decode_hex("destination node id", &params.destination)?;
        let source = params
            .source
            .as_deref()
            .map(|source| decode_hex("source node id", source))
            .transpose()?;
        let mut cln = self.cln();
        let response = runtime::spawn(async move {
            let source = match source {
                Some(source) => source,
                None => {
                    cln.getinfo(pb::GetinfoRequest::default())
                        .await?
                        .into_inner()
                        .id
                }
            };
            let request = pb::GetroutesRequest {
                source,
                destination,
                amount_msat: Some(amount(params.amount_msat)),
                layers: params.layers,
                maxfee_msat: Some(amount(params.maxfee_msat)),
                final_cltv: params.final_cltv,
                maxdelay: params.maxdelay,
                ..Default::default()
            };
            cln.get_routes(request).await
        })
        .await?;
        RoutesResult::try_from(response.into_inner())
    }

    // -- Node: backup ------------------------------------------------------

    /// The node's static channel backups (`scb` entries).
    pub async fn static_backup(&self) -> Result<Vec<Vec<u8>>, EmberError> {
        let mut cln = self.cln();
        let response =
            runtime::spawn(async move { cln.static_backup(pb::StaticbackupRequest {}).await })
                .await?;
        Ok(response.into_inner().scb)
    }

    pub async fn get_emergency_recover_data(&self) -> Result<EmergencyRecoverData, EmberError> {
        let mut cln = self.cln();
        let response = runtime::spawn(async move {
            cln.get_emergency_recover_data(pb::GetemergencyrecoverdataRequest {})
                .await
        })
        .await?;
        Ok(response.into_inner().into())
    }

    // -- Node: messages and keysend ----------------------------------------

    /// Signs `message` with the node key.
    pub async fn sign_message(&self, message: String) -> Result<SignedMessage, EmberError> {
        let mut cln = self.cln();
        let request = pb::SignmessageRequest { message };
        let response = runtime::spawn(async move { cln.sign_message(request).await })
            .await?
            .into_inner();
        Ok(SignedMessage {
            signature: hex::encode(&response.signature),
            recid: hex::encode(&response.recid),
            zbase: response.zbase,
        })
    }

    /// Checks a zbase signature of `message`, against `pubkey` (hex) when
    /// given.
    pub async fn check_message(
        &self,
        message: String,
        zbase: String,
        pubkey: Option<String>,
    ) -> Result<MessageCheck, EmberError> {
        let request = pb::CheckmessageRequest {
            message,
            zbase,
            pubkey: pubkey
                .as_deref()
                .map(|key| decode_hex("public key", key))
                .transpose()?,
        };
        let mut cln = self.cln();
        let response = runtime::spawn(async move { cln.check_message(request).await })
            .await?
            .into_inner();
        Ok(MessageCheck {
            verified: response.verified,
            pubkey: hex::encode(&response.pubkey),
        })
    }

    /// Pays a node directly, without an invoice.
    pub async fn xkeysend(&self, params: KeysendParams) -> Result<XpayResult, EmberError> {
        let request = pb::XkeysendRequest {
            destination: decode_hex("destination node id", &params.destination)?,
            amount_msat: Some(amount(params.amount_msat)),
            label: params.label,
            maxfee: params.maxfee_msat.map(amount),
            layers: params.layers,
            retry_for: params.retry_for,
            maxdelay: params.maxdelay,
            extratlvs: params.extratlvs,
        };
        let mut cln = self.cln();
        let response = runtime::spawn(async move { cln.xkeysend(request).await }).await?;
        XpayResult::try_from(response.into_inner())
    }

    // -- Assets ------------------------------------------------------------

    /// The assets ember supports (server config, not node state).
    pub async fn list_assets(&self) -> Result<Vec<AssetInfo>, EmberError> {
        let assets = self.client.assets();
        let list = runtime::spawn(async move { assets.list_assets().await }).await?;
        Ok(list.into_iter().map(AssetInfo::from).collect())
    }

    /// An invoice payable in `asset` (`lbtc` or an issued asset id).
    pub async fn create_asset_invoice(
        &self,
        asset: String,
        amount_msat: u64,
        label: String,
        description: String,
    ) -> Result<AssetInvoiceResult, EmberError> {
        let assets = self.client.assets();
        let response = runtime::spawn(async move {
            assets
                .create_invoice(asset, amount_msat, label, description)
                .await
        })
        .await?;
        Ok(AssetInvoiceResult {
            wrapped: response.wrapped,
            bolt11: response.bolt11,
            payment_hash: response.payment_hash,
        })
    }

    /// Estimates paying `wrapped` in `from_asset` (`None`: the first pair
    /// configured for the invoice's asset).
    pub async fn quote_asset_invoice(
        &self,
        wrapped: String,
        from_asset: Option<String>,
    ) -> Result<AssetQuote, EmberError> {
        let assets = self.client.assets();
        let response =
            runtime::spawn(async move { assets.quote_invoice(wrapped, from_asset).await }).await?;
        Ok(response.into())
    }

    /// Pays `wrapped`, through a swap when `from_asset` differs from the
    /// invoice's asset. `tier`: the pricing tier (`None`: ember's default).
    pub async fn pay_asset_invoice(
        &self,
        wrapped: String,
        tier: Option<String>,
        from_asset: Option<String>,
    ) -> Result<PayAssetInvoiceResult, EmberError> {
        let assets = self.client.assets();
        let response =
            runtime::spawn(
                async move { assets.pay_invoice(wrapped, tier, from_asset, None).await },
            )
            .await?;
        Ok(PayAssetInvoiceResult {
            payment_preimage: response.payment_preimage,
            status: response.status,
        })
    }

    /// Balances per asset (channels and the asset wallet) and the asset
    /// wallet's L-BTC fee balance.
    pub async fn asset_balances(&self) -> Result<AssetBalances, EmberError> {
        let assets = self.client.assets();
        let response = runtime::spawn(async move { assets.balances().await }).await?;
        Ok(response.into())
    }

    /// A fresh address of the asset wallet; it receives any asset.
    pub async fn new_asset_address(&self) -> Result<String, EmberError> {
        let assets = self.client.assets();
        Ok(runtime::spawn(async move { assets.new_address().await }).await?)
    }

    /// Sends `amount_msat` (whole base units) of `asset` from the asset
    /// wallet; returns the txid.
    pub async fn send_asset(
        &self,
        address: String,
        asset: String,
        amount_msat: u64,
    ) -> Result<String, EmberError> {
        let assets = self.client.assets();
        Ok(runtime::spawn(async move { assets.send(address, asset, amount_msat).await }).await?)
    }

    pub async fn list_asset_utxos(&self) -> Result<Vec<AssetUtxo>, EmberError> {
        let assets = self.client.assets();
        let utxos = runtime::spawn(async move { assets.utxos().await }).await?;
        Ok(utxos.into_iter().map(AssetUtxo::from).collect())
    }

    pub async fn list_asset_transactions(&self) -> Result<Vec<AssetWalletTx>, EmberError> {
        let assets = self.client.assets();
        let transactions = runtime::spawn(async move { assets.transactions().await }).await?;
        Ok(transactions.into_iter().map(AssetWalletTx::from).collect())
    }

    /// Opens a channel in `asset` to the connected `peer_id`, funded from
    /// the asset wallet, with `fee_reserve_sat` L-BTC for its fees (`None`:
    /// the node's default).
    pub async fn open_asset_channel(
        &self,
        peer_id: String,
        asset: String,
        amount_msat: u64,
        fee_reserve_sat: Option<u64>,
        announce: bool,
        dual_fund: bool,
    ) -> Result<OpenAssetChannelResult, EmberError> {
        let assets = self.client.assets();
        let response = runtime::spawn(async move {
            assets
                .open_channel(
                    peer_id,
                    asset,
                    amount_msat,
                    fee_reserve_sat,
                    announce,
                    dual_fund,
                )
                .await
        })
        .await?;
        Ok(OpenAssetChannelResult {
            txid: response.txid,
            channel_id: response.channel_id,
        })
    }

    /// The shared swap node; `None` when the server has none configured.
    pub async fn swap_service(&self) -> Result<Option<SwapService>, EmberError> {
        let assets = self.client.assets();
        let pair = runtime::spawn(async move { assets.swap_service().await }).await?;
        Ok(pair.map(|(node_id, addr)| SwapService { node_id, addr }))
    }

    /// The test-network faucet for `asset`.
    pub async fn get_faucet(&self, asset: String) -> Result<FaucetInfo, EmberError> {
        let assets = self.client.assets();
        let response = runtime::spawn(async move { assets.faucet(&asset).await }).await?;
        Ok(response.into())
    }

    /// Claims `asset` from the faucet into this node.
    pub async fn claim_faucet(&self, asset: String) -> Result<FaucetClaim, EmberError> {
        let assets = self.client.assets();
        let response = runtime::spawn(async move { assets.claim_faucet(&asset).await }).await?;
        Ok(response.into())
    }
}
