package app.light.wallet.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import app.light.wallet.ui.theme.Tokens
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.NotFoundException
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Full-screen in-app camera that scans one QR code and hands back its text
 * (see [invoiceFromQr] to turn a payment QR into a pasteable invoice).
 * Asks for the camera permission itself; denied, it says so and stays
 * closable.
 */
@Composable
fun QrScannerDialog(onResult: (String) -> Unit, onDismiss: () -> Unit) {
    val context = LocalContext.current
    var granted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED,
        )
    }
    var denied by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        granted = it
        denied = !it
    }
    LaunchedEffect(Unit) { if (!granted) launcher.launch(Manifest.permission.CAMERA) }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            if (granted) {
                CameraQrPreview(onResult)
                // Viewfinder
                Box(
                    Modifier
                        .align(Alignment.Center)
                        .size(250.dp)
                        .border(2.dp, Tokens.Accent, RoundedCornerShape(22.dp)),
                )
            }
            Column(
                Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    when {
                        granted -> "Point the camera at an invoice QR code"
                        denied -> "Camera access was denied. Allow it in system settings to scan invoices."
                        else -> "Waiting for camera access…"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color.White,
                    textAlign = TextAlign.Center,
                )
            }
            Box(
                Modifier
                    .align(Alignment.TopEnd)
                    .statusBarsPadding()
                    .padding(16.dp)
                    .size(42.dp)
                    .background(Color(0x66000000), CircleShape)
                    .noRipple(onClick = onDismiss),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Filled.Close, "Close scanner", tint = Color.White)
            }
        }
    }
}

@Composable
private fun CameraQrPreview(onResult: (String) -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val latestOnResult by rememberUpdatedState(onResult)
    val previewView = remember { PreviewView(context).apply { scaleType = PreviewView.ScaleType.FILL_CENTER } }

    DisposableEffect(lifecycleOwner) {
        val executor = Executors.newSingleThreadExecutor()
        val done = AtomicBoolean(false)
        val reader = MultiFormatReader().apply {
            setHints(
                mapOf(
                    DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE),
                    DecodeHintType.TRY_HARDER to true,
                ),
            )
        }
        val providerFuture = ProcessCameraProvider.getInstance(context)
        var provider: ProcessCameraProvider? = null
        providerFuture.addListener({
            val p = providerFuture.get()
            provider = p
            val preview = Preview.Builder().build().also { it.surfaceProvider = previewView.surfaceProvider }
            val analysis = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
            analysis.setAnalyzer(executor) { image ->
                val text = image.use { decodeQr(reader, it) }
                if (text != null && done.compareAndSet(false, true)) {
                    ContextCompat.getMainExecutor(context).execute { latestOnResult(text) }
                }
            }
            runCatching {
                p.unbindAll()
                p.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
            }
        }, ContextCompat.getMainExecutor(context))

        onDispose {
            provider?.unbindAll()
            executor.shutdown()
        }
    }

    AndroidView(factory = { previewView }, modifier = Modifier.fillMaxSize())
}

/** The QR text in [image]'s luminance (Y) plane, or null if none is found. */
private fun decodeQr(reader: MultiFormatReader, image: ImageProxy): String? {
    val plane = image.planes[0]
    val buf = plane.buffer
    val rowStride = plane.rowStride
    val data = ByteArray(buf.remaining()).also { buf.get(it) }
    // rowStride may exceed the width: the luminance source takes the padded
    // width and crops to the real one.
    val source = PlanarYUVLuminanceSource(
        data, rowStride, image.height, 0, 0, image.width, image.height, false,
    )
    return try {
        reader.decodeWithState(BinaryBitmap(HybridBinarizer(source))).text
    } catch (_: NotFoundException) {
        // Light-on-dark codes: try the inverted image too.
        runCatching { reader.decodeWithState(BinaryBitmap(HybridBinarizer(source.invert()))).text }.getOrNull()
    } catch (_: Exception) {
        null
    } finally {
        reader.reset()
    }
}

/**
 * A scanned payment QR as an invoice for the Pay field: strips a
 * `lightning:` URI scheme, takes the `lightning=` parameter of a BIP21-style
 * `bitcoin:`/`liquidnetwork:` URI, and lowercases a bolt11/bolt12 string
 * (QR codes often carry them uppercased for a denser encoding). Anything
 * else - an asset invoice wrapper, which is case-sensitive - is returned
 * trimmed but otherwise as is.
 */
fun invoiceFromQr(raw: String): String {
    var s = raw.trim()
    val query = s.substringAfter('?', "")
    if (query.isNotEmpty() && !s.startsWith("lightning:", ignoreCase = true)) {
        query.split('&').firstOrNull { it.startsWith("lightning=", ignoreCase = true) }?.let {
            s = java.net.URLDecoder.decode(it.substringAfter('='), "UTF-8")
        }
    }
    if (s.startsWith("lightning:", ignoreCase = true)) s = s.substring("lightning:".length)
    return if (s.startsWith("ln", ignoreCase = true)) s.lowercase() else s
}

/** Prefixes of case-insensitive (bech32/blech32) strings: bolt11/bolt12, Liquid addresses. */
private val CASE_INSENSITIVE_PREFIXES = listOf("ln", "lq1", "tlq1", "ex1", "tex1", "el1", "ert1")

/**
 * What to encode in a QR for [s]: uppercased when [s] is case-insensitive
 * (a denser QR, alphanumeric mode), as is otherwise - an asset invoice
 * wrapper is base64 and a legacy Liquid address base58, where changing
 * the case changes the string.
 */
fun qrText(s: String): String =
    if (CASE_INSENSITIVE_PREFIXES.any { s.startsWith(it, ignoreCase = true) }) s.uppercase() else s
