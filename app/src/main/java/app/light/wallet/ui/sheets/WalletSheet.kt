package app.light.wallet.ui.sheets

import app.light.wallet.core.InvoiceEntry
import app.light.wallet.core.PayListEntry
import app.light.wallet.core.PeerChannel

/** Every bottom sheet in the app, mirroring the design's sheet layer. */
sealed interface WalletSheet {
    /** On-chain address + QR, for L-BTC ([assetId] null) or an issued asset. */
    data class Receive(val assetSymbol: String? = null, val assetId: String? = null) : WalletSheet
    data object SendChain : WalletSheet                     // on-chain withdraw
    /** On-chain send of an issued asset; its fee is L-BTC. */
    data class SendAsset(val assetId: String, val symbol: String) : WalletSheet
    /** The testnet faucet for an asset ([assetId] null = L-BTC). */
    data class Faucet(val assetId: String?, val symbol: String) : WalletSheet
    /** Invoice creation; [assetId] preselects an issued asset (null = L-BTC). */
    data class NewInvoice(val assetId: String? = null) : WalletSheet
    /**
     * [wrapped] is non-null for an asset invoice (a self-contained string
     * carrying the asset it requires, since BOLT11 has none) - share/scan
     * that instead of [bolt11] in that case.
     */
    data class NewInvoiceResult(
        val bolt11: String,
        val paymentHash: String,
        val expiresAt: ULong,
        val wrapped: String? = null,
    ) : WalletSheet
    data class Pay(val prefill: String = "") : WalletSheet  // xpay
    /** [assetId] preselects a channel in an issued asset (null = L-BTC). */
    data class OpenChannel(val assetId: String? = null) : WalletSheet
    data class InvoiceDetail(val invoice: InvoiceEntry) : WalletSheet
    data class PaymentDetail(val pay: PayListEntry) : WalletSheet
    data class ActivePaymentDetail(val paymentId: Long) : WalletSheet
    data class ChannelDetail(val channel: PeerChannel) : WalletSheet
    data object CheckRoute : WalletSheet                    // askrene getroutes dry-run
    data object NodeInfoSheet : WalletSheet
    data object Seed : WalletSheet
    data object DropWallet : WalletSheet
}
