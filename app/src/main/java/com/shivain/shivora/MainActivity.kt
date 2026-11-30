package com.shivain.shivora

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.IntentFilter
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import androidx.webkit.WebViewClientCompat
import com.shivain.shivora.overlay.FloatingAssistantAppFrame
import com.shivain.shivora.overlay.FloatingAssistantService
import com.shivain.shivora.overlay.OverlayPermissionState
import com.shivain.shivora.overlay.overlayPermissionState
import com.shivain.shivora.reminders.ReminderEngine
import com.shivain.shivora.reminders.ReminderWebMessageListener
import com.shivain.shivora.ui.theme.SHIVORATheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var reminderEngine: ReminderEngine
    private var embeddedWebView: WebView? = null
    private var notificationPermissionCallback: ((Boolean) -> Unit)? = null
    private var bridgeSupported = false
    private var overlayEnabled by mutableStateOf(false)
    private var overlayFeedback by mutableStateOf<String?>(null)
    private var showOverlayPermissionDialog by mutableStateOf(false)
    private var showAssistantEntry by mutableStateOf(false)
    private var permissionRequestPending = false
    private var appPageLoaded = false
    private var pendingAssistantAction: String? = null
    private var assistantDispatchAttempts = 0
    private val overlayStateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: android.content.Context, intent: Intent) {
            overlayEnabled = intent.getBooleanExtra(FloatingAssistantService.EXTRA_ENABLED, false)
        }
    }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val callback = notificationPermissionCallback
            notificationPermissionCallback = null
            callback?.invoke(granted)
            if (granted && ::reminderEngine.isInitialized) {
                lifecycleScope.launch(Dispatchers.IO) {
                    reminderEngine.rescheduleAfterSystemChange()
                }
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        configureSystemBars()
        reminderEngine = ReminderEngine(applicationContext)
        reminderEngine.ensureNotificationChannels()
        bridgeSupported = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
        overlayEnabled = FloatingAssistantService.isEnabled(this)
        showAssistantEntry = intent?.getBooleanExtra(EXTRA_SHOW_ASSISTANT_ENTRY, false) == true

        androidx.core.content.ContextCompat.registerReceiver(
            this,
            overlayStateReceiver,
            IntentFilter(FloatingAssistantService.ACTION_STATE_CHANGED),
            androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        setContent {
            SHIVORATheme {
                Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFF080808)) {
                    FloatingAssistantAppFrame(
                        overlayEnabled = overlayEnabled,
                        feedback = overlayFeedback,
                        showPermissionExplanation = showOverlayPermissionDialog,
                        showAssistantEntry = showAssistantEntry,
                        onToggleOverlay = ::toggleFloatingAssistant,
                        onOpenPermissionSettings = ::openOverlayPermissionSettings,
                        onDismissPermissionExplanation = { showOverlayPermissionDialog = false },
                        onDismissAssistantEntry = { showAssistantEntry = false },
                        onChooseAssistantAction = ::chooseAssistantAction,
                    ) { contentModifier ->
                        if (bridgeSupported) {
                            androidx.compose.ui.viewinterop.AndroidView(
                                modifier = contentModifier,
                                factory = { createWebView() },
                                update = {},
                            )
                        } else {
                            BridgeUnavailable()
                        }
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (permissionRequestPending) {
            permissionRequestPending = false
            if (Settings.canDrawOverlays(this)) startFloatingAssistant()
            else overlayFeedback = "Permission was not granted. Enable Display over other apps to use the floating assistant."
        } else {
            overlayEnabled = FloatingAssistantService.isEnabled(this)
        }
        if (::reminderEngine.isInitialized) {
            lifecycleScope.launch(Dispatchers.IO) {
                reminderEngine.rescheduleAfterSystemChange()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(EXTRA_SHOW_ASSISTANT_ENTRY, false)) showAssistantEntry = true
    }

    override fun onDestroy() {
        embeddedWebView?.apply {
            stopLoading()
            webChromeClient = null
            webViewClient = WebViewClient()
            removeAllViews()
            destroy()
        }
        embeddedWebView = null
        runCatching { unregisterReceiver(overlayStateReceiver) }
        super.onDestroy()
    }

    internal fun requestNotificationPermission(callback: (Boolean) -> Unit) {
        if (
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
            || ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED
        ) {
            callback(true)
            return
        }
        if (notificationPermissionCallback != null) {
            callback(false)
            return
        }
        notificationPermissionCallback = callback
        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    internal fun openExactAlarmSettings(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || reminderEngine.exactAlarmsAllowed()) return true
        return try {
            startActivity(
                Intent(
                    Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:$packageName"),
                ),
            )
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }

    internal fun openNotificationSettings(): Boolean {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                .setData(Uri.parse("package:$packageName"))
        }
        try {
            startActivity(intent)
            return true
        } catch (_: ActivityNotFoundException) {
            Log.w(TAG, "Notification settings could not be opened.")
            return false
        }
    }

    private fun toggleFloatingAssistant() {
        overlayFeedback = null
        if (overlayEnabled) {
            stopService(Intent(this, FloatingAssistantService::class.java))
            FloatingAssistantService.setEnabled(this, false)
            overlayEnabled = false
            return
        }
        if (overlayPermissionState(Settings.canDrawOverlays(this)) == OverlayPermissionState.GRANTED) {
            startFloatingAssistant()
        } else {
            showOverlayPermissionDialog = true
        }
    }

    private fun openOverlayPermissionSettings() {
        showOverlayPermissionDialog = false
        permissionRequestPending = true
        try {
            startActivity(
                Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:$packageName"),
                ),
            )
        } catch (_: ActivityNotFoundException) {
            permissionRequestPending = false
            overlayFeedback = "Android overlay permission settings are unavailable on this device."
        }
    }

    private fun startFloatingAssistant() {
        if (overlayPermissionState(Settings.canDrawOverlays(this)) != OverlayPermissionState.GRANTED) {
            overlayEnabled = false
            overlayFeedback = "Grant Display over other apps permission before enabling the assistant."
            return
        }
        if (!lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) {
            overlayFeedback = "Open SHIVORA before enabling the floating assistant."
            return
        }
        try {
            androidx.core.content.ContextCompat.startForegroundService(
                this,
                Intent(this, FloatingAssistantService::class.java),
            )
            FloatingAssistantService.setEnabled(this, true)
            overlayEnabled = true
            overlayFeedback = null
        } catch (_: SecurityException) {
            overlayEnabled = false
            overlayFeedback = "Android did not allow the floating assistant to start. Check permission and try again."
        } catch (_: IllegalStateException) {
            overlayEnabled = false
            overlayFeedback = "Android could not start the foreground overlay service. Keep SHIVORA open and try again."
        }
    }

    private fun chooseAssistantAction(action: String) {
        showAssistantEntry = false
        pendingAssistantAction = action
        dispatchPendingAssistantAction()
    }

    /** Intent contract: overlay/notification opens the sheet; selections dispatch the named web event after React is ready. */
    private fun dispatchPendingAssistantAction() {
        val action = pendingAssistantAction ?: return
        val webView = embeddedWebView ?: return
        if (!appPageLoaded) return
        if (assistantDispatchAttempts >= MAX_ASSISTANT_DISPATCH_ATTEMPTS) {
            pendingAssistantAction = null
            overlayFeedback = "The assistant shortcut could not reach the app. Return to SHIVORA and try again."
            return
        }
        assistantDispatchAttempts += 1
        webView.evaluateJavascript(
            "document.documentElement.dataset.shivoraAssistantReady === 'true'",
        ) { ready ->
            if (pendingAssistantAction != action) return@evaluateJavascript
            if (ready == "true") {
                pendingAssistantAction = null
                assistantDispatchAttempts = 0
                val encodedAction = org.json.JSONObject.quote(action)
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('shivora:assistant-action',{detail:{action:$encodedAction}}))",
                    null,
                )
            } else {
                webView.postDelayed({ dispatchPendingAssistantAction() }, ASSISTANT_DISPATCH_RETRY_MS)
            }
        }
    }

    private fun createWebView(): WebView {
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val webView = WebView(this)
        embeddedWebView = webView
        webView.setBackgroundColor(android.graphics.Color.rgb(8, 8, 8))
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        webView.isVerticalScrollBarEnabled = false
        @Suppress("DEPRECATION")
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = false
            allowFileAccess = false
            allowContentAccess = false
            allowFileAccessFromFileURLs = false
            allowUniversalAccessFromFileURLs = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            blockNetworkLoads = true
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) safeBrowsingEnabled = true
        }

        WebViewCompat.addWebMessageListener(
            webView,
            BRIDGE_OBJECT_NAME,
            setOf(APP_ORIGIN),
            ReminderWebMessageListener(this, reminderEngine),
        )
        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest,
            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

            @Suppress("DEPRECATION")
            override fun shouldInterceptRequest(view: WebView, url: String): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(Uri.parse(url))

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !isLocalAppUrl(request.url)

            @Suppress("DEPRECATION")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean =
                !isLocalAppUrl(Uri.parse(url))

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                if (isLocalAppUrl(Uri.parse(url))) {
                    appPageLoaded = true
                    dispatchPendingAssistantAction()
                    view.evaluateJavascript(
                        "document.documentElement.classList.add('native-insets-managed')",
                        null,
                    )
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                view.post { view.loadUrl(APP_START_URL) }
                return true
            }
        }
        webView.loadUrl(APP_START_URL)
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        return webView
    }

    private fun configureSystemBars() {
        val background = android.graphics.Color.rgb(8, 10, 12)
        window.statusBarColor = background
        window.navigationBarColor = background
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }

    private fun isLocalAppUrl(uri: Uri): Boolean =
        uri.scheme == "https"
            && uri.host == APP_HOST
            && (uri.port == -1 || uri.port == 443)

    companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val APP_ORIGIN = "https://$APP_HOST"
        private const val APP_START_URL = "$APP_ORIGIN/index.html"
        private const val BRIDGE_OBJECT_NAME = "ShivoraBridge"
        const val EXTRA_SHOW_ASSISTANT_ENTRY = "com.shivain.shivora.extra.SHOW_ASSISTANT_ENTRY"
        private const val MAX_ASSISTANT_DISPATCH_ATTEMPTS = 100
        private const val ASSISTANT_DISPATCH_RETRY_MS = 100L
        private const val TAG = "ShivoraWebView"
    }
}

@Composable
private fun BridgeUnavailable() {
    Box(
        modifier = Modifier.fillMaxSize().background(Color(0xFF080808)),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            "Update Android System WebView to use SHIVORA reminders.",
            color = Color(0xFFF1F0ED),
            fontSize = 16.sp,
        )
    }
}
