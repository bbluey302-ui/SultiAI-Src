package com.example.sultiai.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaPlayer
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.sultiai.data.ScannerApi
import com.example.sultiai.data.ScannerApiException
import com.example.sultiai.data.ScannerTranslationResult
import com.example.sultiai.ui.theme.TealPrimary
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.launch
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

private enum class ScanPhase { CAMERA, RESULT }

private data class LangOption(val code: String, val label: String)

private val SOURCE_LANGUAGES = listOf(
    LangOption("auto", "Auto-detect"),
    LangOption("cebuano", "Cebuano / Bisaya"),
    LangOption("filipino", "Filipino / Tagalog"),
    LangOption("english", "English"),
)

private val TARGET_LANGUAGES = listOf(
    LangOption("cebuano", "Cebuano / Bisaya"),
    LangOption("filipino", "Filipino / Tagalog"),
    LangOption("english", "English"),
)

@Composable
fun ScannerScreen(onClose: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current

    var permissionGranted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted -> permissionGranted = granted }
    LaunchedEffect(Unit) {
        if (!permissionGranted) permissionLauncher.launch(Manifest.permission.CAMERA)
    }

    var phase by remember { mutableStateOf(ScanPhase.CAMERA) }
    var scannedText by remember { mutableStateOf("") }
    var sourceLanguage by remember { mutableStateOf("auto") }
    var targetLanguage by remember { mutableStateOf("cebuano") }
    var translation by remember { mutableStateOf<ScannerTranslationResult?>(null) }
    var translating by remember { mutableStateOf(false) }
    var ocrBusy by remember { mutableStateOf(false) }
    var speaking by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var infoMessage by remember { mutableStateOf<String?>(null) }

    var mediaPlayer by remember { mutableStateOf<MediaPlayer?>(null) }
    DisposableEffect(Unit) {
        onDispose { mediaPlayer?.release() }
    }

    fun stopSpeaking() {
        mediaPlayer?.release()
        mediaPlayer = null
        speaking = false
    }

    fun playTts(text: String, language: String) {
        stopSpeaking()
        speaking = true
        scope.launch {
            val bytes = ScannerApi.synthesizeSpeech(text, language)
            if (bytes == null || bytes.isEmpty()) {
                speaking = false
                errorMessage = "Voice playback is unavailable right now."
                return@launch
            }
            runCatching {
                val file = File(context.cacheDir, "scanner_tts.mp3")
                file.writeBytes(bytes)
                val player = MediaPlayer()
                mediaPlayer = player
                player.setDataSource(file.absolutePath)
                player.setOnCompletionListener {
                    it.release()
                    if (mediaPlayer === it) mediaPlayer = null
                    speaking = false
                }
                player.setOnErrorListener { mp, _, _ ->
                    mp.release()
                    if (mediaPlayer === mp) mediaPlayer = null
                    speaking = false
                    true
                }
                player.prepare()
                player.start()
            }.onFailure {
                speaking = false
                errorMessage = "Could not play audio."
            }
        }
    }

    fun translateNow() {
        val text = scannedText.trim()
        if (text.isEmpty()) {
            errorMessage = "Wala pay na-detect nga text. I-scan balik o mag-type og text."
            return
        }
        translating = true
        errorMessage = null
        infoMessage = null
        scope.launch {
            try {
                translation = ScannerApi.translate(text, sourceLanguage, targetLanguage)
            } catch (e: ScannerApiException) {
                translation = null
                val suffix = if (e.retryAfterSeconds > 0) " (retry in ${e.retryAfterSeconds}s)" else ""
                errorMessage = "${e.message}$suffix"
            } catch (e: Exception) {
                translation = null
                errorMessage = "Translation failed. Check your connection and try again."
            } finally {
                translating = false
            }
        }
    }

    BackHandler { if (phase == ScanPhase.RESULT) phase = ScanPhase.CAMERA else onClose() }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Scan & Translate", fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = { if (phase == ScanPhase.RESULT) phase = ScanPhase.CAMERA else onClose() }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.surface
                )
            )
        },
        containerColor = MaterialTheme.colorScheme.background
    ) { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding)) {
            when {
                !permissionGranted -> PermissionDeniedView(
                    onRequest = { permissionLauncher.launch(Manifest.permission.CAMERA) }
                )
                phase == ScanPhase.CAMERA -> CameraPhase(
                    onTextScanned = { text ->
                        scannedText = text
                        translation = null
                        errorMessage = null
                        phase = ScanPhase.RESULT
                    },
                    ocrBusy = ocrBusy,
                    onOcrBusyChange = { ocrBusy = it },
                    onClose = onClose,
                )
                else -> ResultPhase(
                    scannedText = scannedText,
                    onScannedTextChange = {
                        scannedText = it
                        translation = null
                    },
                    sourceLanguage = sourceLanguage,
                    onSourceLanguageChange = {
                        sourceLanguage = it
                        translation = null
                    },
                    targetLanguage = targetLanguage,
                    onTargetLanguageChange = {
                        targetLanguage = it
                        translation = null
                    },
                    translation = translation,
                    translating = translating,
                    speaking = speaking,
                    errorMessage = errorMessage,
                    infoMessage = infoMessage,
                    onTranslate = ::translateNow,
                    onListen = {
                        val result = translation
                        if (result != null && result.translation.isNotBlank()) {
                            if (speaking) stopSpeaking() else playTts(result.translation, targetLanguage)
                        } else {
                            errorMessage = "I-translate una para masultian."
                        }
                    },
                    onCopy = {
                        val result = translation
                        clipboard.setText(AnnotatedString(result?.translation ?: scannedText))
                        infoMessage = "Nakopy sa clipboard."
                    },
                    onClear = {
                        scannedText = ""
                        translation = null
                        errorMessage = null
                        infoMessage = null
                        stopSpeaking()
                    },
                    onRescan = {
                        phase = ScanPhase.CAMERA
                        translation = null
                        errorMessage = null
                        infoMessage = null
                        stopSpeaking()
                    },
                )
            }
        }
    }
}

@Composable
private fun PermissionDeniedView(onRequest: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(
            imageVector = Icons.Default.PhotoCamera,
            contentDescription = null,
            tint = TealPrimary,
            modifier = Modifier.size(72.dp)
        )
        Spacer(modifier = Modifier.height(16.dp))
        Text(
            text = "Camera permission needed",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold
        )
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = "SultiAI uses the camera only to read text on your device (on-device OCR). No photos are uploaded.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
        )
        Spacer(modifier = Modifier.height(20.dp))
        Button(
            onClick = onRequest,
            shape = RoundedCornerShape(12.dp),
            colors = ButtonDefaults.buttonColors(containerColor = TealPrimary)
        ) {
            Text("Grant Camera Access")
        }
    }
}

@Composable
private fun CameraPhase(
    onTextScanned: (String) -> Unit,
    ocrBusy: Boolean,
    onOcrBusyChange: (Boolean) -> Unit,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val captureRequested = remember { AtomicBoolean(false) };

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        CameraPreview(
            context = context,
            lifecycleOwner = lifecycleOwner,
            captureRequested = captureRequested,
            onTextScanned = onTextScanned,
            onOcrBusyChange = onOcrBusyChange,
        )

        // Top hint bar
        Surface(
            color = Color.Black.copy(alpha = 0.55f),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = 16.dp, start = 24.dp, end = 24.dp)
        ) {
            Text(
                text = "Point the camera at printed or written text, then tap capture.",
                color = Color.White,
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)
            )
        }

        // Close button
        IconButton(
            onClick = onClose,
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(8.dp)
                .background(Color.Black.copy(alpha = 0.45f), CircleShape)
        ) {
            Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.White)
        }

        // Bottom capture controls
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .padding(bottom = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            if (ocrBusy) {
                CircularProgressIndicator(color = Color.White, modifier = Modifier.size(28.dp))
                Spacer(modifier = Modifier.height(8.dp))
                Text("Reading text…", color = Color.White, style = MaterialTheme.typography.labelMedium)
            }
            Spacer(modifier = Modifier.height(12.dp))
            Surface(
                onClick = {
                    if (!ocrBusy) {
                        captureRequested.set(true)
                        onOcrBusyChange(true)
                    }
                },
                shape = CircleShape,
                color = Color.White,
                modifier = Modifier
                    .size(76.dp)
                    .testTag("scanner_capture_button")
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Surface(
                        shape = CircleShape,
                        color = TealPrimary,
                        modifier = Modifier.size(62.dp)
                    ) {}
                }
            }
        }
    }
}

@Composable
private fun CameraPreview(
    context: android.content.Context,
    lifecycleOwner: LifecycleOwner,
    captureRequested: AtomicBoolean,
    onTextScanned: (String) -> Unit,
    onOcrBusyChange: (Boolean) -> Unit,
) {
    val recognizer = remember { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
    val executor = remember { Executors.newSingleThreadExecutor() }
    val providerHolder = remember { arrayOfNulls<ProcessCameraProvider>(1) }
    DisposableEffect(Unit) {
        onDispose {
            executor.shutdown()
            providerHolder[0]?.unbindAll()
        }
    }

    AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { ctx ->
            val previewView = PreviewView(ctx).apply {
                scaleType = PreviewView.ScaleType.FILL_CENTER
            }

            val providerFuture = ProcessCameraProvider.getInstance(ctx)
            providerFuture.addListener({
                runCatching {
                val provider = providerFuture.get()
                providerHolder[0] = provider
                val preview = Preview.Builder().build().also {
                    it.setSurfaceProvider(previewView.surfaceProvider)
                }
                val analysis = ImageAnalysis.Builder()
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build()

                val analyzer = ImageAnalysis.Analyzer { proxy: ImageProxy ->
                    val image = proxy.image
                    if (captureRequested.get() && image != null) {
                        captureRequested.set(false)
                        val inputImage = InputImage.fromMediaImage(
                            image,
                            proxy.imageInfo.rotationDegrees
                        )
                        recognizer.process(inputImage)
                            .addOnSuccessListener { vision ->
                                val text = vision.text.trim()
                                if (text.isNotEmpty()) {
                                    onTextScanned(text)
                                }
                                onOcrBusyChange(false)
                                proxy.close()
                            }
                            .addOnFailureListener {
                                onOcrBusyChange(false)
                                proxy.close()
                            }
                    } else {
                        proxy.close()
                    }
                }
                analysis.setAnalyzer(executor, analyzer)

                runCatching {
                    provider.unbindAll()
                    provider.bindToLifecycle(
                        lifecycleOwner,
                        CameraSelector.DEFAULT_BACK_CAMERA,
                        preview,
                        analysis
                    )
                }
                }
            }, ContextCompat.getMainExecutor(ctx))

            previewView
        }
    )
}

@Composable
private fun ResultPhase(
    scannedText: String,
    onScannedTextChange: (String) -> Unit,
    sourceLanguage: String,
    onSourceLanguageChange: (String) -> Unit,
    targetLanguage: String,
    onTargetLanguageChange: (String) -> Unit,
    translation: ScannerTranslationResult?,
    translating: Boolean,
    speaking: Boolean,
    errorMessage: String?,
    infoMessage: String?,
    onTranslate: () -> Unit,
    onListen: () -> Unit,
    onCopy: () -> Unit,
    onClear: () -> Unit,
    onRescan: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Scanned text card
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Scanned Text",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    TextButton(onClick = onClear) { Text("Clear") }
                }
                OutlinedTextField(
                    value = scannedText,
                    onValueChange = onScannedTextChange,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 96.dp)
                        .testTag("scanner_text_field"),
                    placeholder = { Text("Detected text appears here — edit if needed") },
                    maxLines = 6
                )
            }
        }

        // Language selectors
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("From", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                LanguageChips(SOURCE_LANGUAGES, sourceLanguage, onSourceLanguageChange)
                Text("To", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                LanguageChips(TARGET_LANGUAGES, targetLanguage, onTargetLanguageChange)
            }
        }

        // Translate button
        Button(
            onClick = onTranslate,
            enabled = !translating,
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(containerColor = TealPrimary),
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .testTag("scanner_translate_button")
        ) {
            if (translating) {
                CircularProgressIndicator(
                    color = Color.White,
                    modifier = Modifier.size(20.dp),
                    strokeWidth = 2.dp
                )
                Spacer(modifier = Modifier.width(10.dp))
                Text("Translating…")
            } else {
                Icon(Icons.Default.Translate, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(8.dp))
                Text("Translate", fontWeight = FontWeight.Bold)
            }
        }

        errorMessage?.let {
            Surface(
                color = MaterialTheme.colorScheme.errorContainer,
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(
                    text = it,
                    color = MaterialTheme.colorScheme.onErrorContainer,
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }
        infoMessage?.let {
            Surface(
                color = TealPrimary.copy(alpha = 0.12f),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text(
                    text = it,
                    color = TealPrimary,
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }

        // Translation result
        translation?.let { result ->
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Translation",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TealPrimary
                    )
                    Text(
                        text = result.translation,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    if (result.literalMeaning.isNotBlank()) {
                        Text(
                            text = result.literalMeaning,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                        )
                    }
                    if (!result.pronunciation.isNullOrBlank()) {
                        Text(
                            text = "Pronunciation: ${result.pronunciation}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                        )
                    }
                    if (result.notes.isNotBlank()) {
                        Text(
                            text = result.notes,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                        )
                    }
                }
            }

            // Action row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ActionChipButton(
                    label = if (speaking) "Stop" else "Listen",
                    icon = if (speaking) Icons.Default.Stop else Icons.Default.VolumeUp,
                    onClick = onListen,
                    modifier = Modifier.weight(1f),
                    testTag = "scanner_listen_button"
                )
                ActionChipButton(
                    label = "Copy",
                    icon = Icons.Default.ContentCopy,
                    onClick = onCopy,
                    modifier = Modifier.weight(1f),
                    testTag = "scanner_copy_button"
                )
                ActionChipButton(
                    label = "Rescan",
                    icon = Icons.Default.PhotoCamera,
                    onClick = onRescan,
                    modifier = Modifier.weight(1f),
                    testTag = "scanner_rescan_button"
                )
            }
        }

        Spacer(modifier = Modifier.height(24.dp))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun LanguageChips(
    options: List<LangOption>,
    selected: String,
    onSelect: (String) -> Unit,
) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        options.forEach { option ->
            FilterChip(
                selected = selected == option.code,
                onClick = { onSelect(option.code) },
                label = { Text(option.label, style = MaterialTheme.typography.labelMedium) },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = TealPrimary,
                    selectedLabelColor = Color.White
                )
            )
        }
    }
}

@Composable
private fun ActionChipButton(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    testTag: String = "",
) {
    OutlinedButton(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        modifier = modifier
            .height(46.dp)
            .then(if (testTag.isNotEmpty()) Modifier.testTag(testTag) else Modifier)
    ) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(modifier = Modifier.width(6.dp))
        Text(label, style = MaterialTheme.typography.labelMedium, maxLines = 1, fontSize = 12.sp)
    }
}
