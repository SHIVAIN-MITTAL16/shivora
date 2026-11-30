package com.shivain.shivora.overlay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import com.shivain.shivora.MainActivity
import kotlin.math.roundToInt

class FloatingAssistantService : Service(), DisplayManager.DisplayListener {
    private val mainHandler = Handler(Looper.getMainLooper())
    private lateinit var windowManager: WindowManager
    private lateinit var displayManager: DisplayManager
    private var overlayRoot: FrameLayout? = null
    private var layoutParams: WindowManager.LayoutParams? = null
    private var safeBounds = OverlayBounds(0, 0, 0, 0)
    private var outerSizePx = 0
    private var displayListenerRegistered = false
    private var downRawX = 0f
    private var downRawY = 0f
    private var dragStartX = 0
    private var dragStartY = 0
    private val dragDetector by lazy {
        OverlayTapDragDetector(ViewConfiguration.get(this).scaledTouchSlop)
    }
    private val permissionCheck = object : Runnable {
        override fun run() {
            if (!Settings.canDrawOverlays(this@FloatingAssistantService)) {
                stopSelf()
            } else {
                mainHandler.postDelayed(this, PERMISSION_CHECK_INTERVAL_MS)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WindowManager::class.java)
        displayManager = getSystemService(DisplayManager::class.java)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_DISABLE) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (overlayPermissionState(Settings.canDrawOverlays(this)) != OverlayPermissionState.GRANTED) {
            stopSelf()
            return START_NOT_STICKY
        }

        return try {
            ensureNotificationChannel()
            startAsForeground()
            attachOverlay()
            if (overlayRoot == null) {
                stopSelf()
                START_NOT_STICKY
            } else {
                publishState(true)
                if (!displayListenerRegistered) {
                    displayManager.registerDisplayListener(this, mainHandler)
                    displayListenerRegistered = true
                }
                mainHandler.removeCallbacks(permissionCheck)
                mainHandler.postDelayed(permissionCheck, PERMISSION_CHECK_INTERVAL_MS)
                START_STICKY
            }
        } catch (_: SecurityException) {
            stopSelf()
            START_NOT_STICKY
        } catch (_: IllegalStateException) {
            stopSelf()
            START_NOT_STICKY
        } catch (_: WindowManager.BadTokenException) {
            stopSelf()
            START_NOT_STICKY
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        repositionForDisplayChange()
    }

    override fun onDisplayAdded(displayId: Int) = Unit
    override fun onDisplayRemoved(displayId: Int) = Unit
    override fun onDisplayChanged(displayId: Int) = repositionForDisplayChange()

    override fun onDestroy() {
        mainHandler.removeCallbacks(permissionCheck)
        if (displayListenerRegistered) runCatching { displayManager.unregisterDisplayListener(this) }
        displayListenerRegistered = false
        overlayRoot?.let { view ->
            runCatching { windowManager.removeView(view) }
        }
        overlayRoot = null
        setEnabled(this, false)
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    private fun attachOverlay() {
        if (overlayRoot != null) return
        outerSizePx = dp(68)
        safeBounds = readSafeBounds()
        val root = FrameLayout(this)
        root.setBackgroundColor(android.graphics.Color.TRANSPARENT)

        val bubble = BubbleGlyphView(this).apply {
            contentDescription = "Open SHIVORA Floating Assistant"
            isFocusable = true
            isClickable = true
            setOnClickListener { openAssistantEntry() }
            setOnTouchListener(::handleBubbleTouch)
        }
        root.addView(
            bubble,
            FrameLayout.LayoutParams(dp(56), dp(56), Gravity.BOTTOM or Gravity.START),
        )

        val close = TextView(this).apply {
            text = "\u00D7"
            textSize = 17f
            gravity = Gravity.CENTER
            setTextColor(PEARL)
            contentDescription = "Disable Floating Assistant"
            isFocusable = true
            isClickable = true
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(GRAPHITE)
                setStroke(dp(1), TEAL)
            }
            setOnClickListener { stopSelf() }
        }
        root.addView(
            close,
            FrameLayout.LayoutParams(dp(23), dp(23), Gravity.TOP or Gravity.END),
        )

        val params = WindowManager.LayoutParams(
            outerSizePx,
            outerSizePx,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            title = "SHIVORA Floating Assistant"
        }
        val preferences = getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
        val yFraction = preferences.getFloat(KEY_Y_FRACTION, 0.5f).coerceIn(0f, 1f)
        params.x = if (preferences.getBoolean(KEY_RIGHT_EDGE, true)) {
            (safeBounds.right - outerSizePx).coerceAtLeast(safeBounds.left)
        } else {
            safeBounds.left
        }
        params.y = safeBounds.top + ((safeBounds.height - outerSizePx).coerceAtLeast(0) * yFraction).roundToInt()
        val clamped = clampBubblePosition(params.x, params.y, safeBounds, outerSizePx)
        params.x = clamped.x
        params.y = clamped.y

        windowManager.addView(root, params)
        overlayRoot = root
        layoutParams = params
    }

    private fun handleBubbleTouch(view: View, event: MotionEvent): Boolean {
        val params = layoutParams ?: return false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downRawX = event.rawX
                downRawY = event.rawY
                dragStartX = params.x
                dragStartY = params.y
                dragDetector.begin(event.rawX, event.rawY)
                return true
            }
            MotionEvent.ACTION_MOVE -> {
                if (dragDetector.move(event.rawX, event.rawY)) {
                    val position = clampBubblePosition(
                        dragStartX + (event.rawX - downRawX).roundToInt(),
                        dragStartY + (event.rawY - downRawY).roundToInt(),
                        safeBounds,
                        outerSizePx,
                    )
                    params.x = position.x
                    params.y = position.y
                    updateOverlayLayout()
                }
                return true
            }
            MotionEvent.ACTION_UP -> {
                val wasTap = dragDetector.finish()
                if (wasTap) {
                    openAssistantEntry()
                } else if (shouldDismissBubbleOnDrop(params.y, safeBounds, outerSizePx)) {
                    stopSelf()
                } else {
                    val snapped = snapBubbleToNearestEdge(params.x, params.y, safeBounds, outerSizePx)
                    params.x = snapped.x
                    params.y = snapped.y
                    savePosition(snapped)
                    updateOverlayLayout()
                }
                return true
            }
            MotionEvent.ACTION_CANCEL -> {
                dragDetector.cancel()
                return true
            }
        }
        return false
    }

    private fun updateOverlayLayout() {
        val root = overlayRoot ?: return
        val params = layoutParams ?: return
        try {
            windowManager.updateViewLayout(root, params)
        } catch (_: SecurityException) {
            stopSelf()
        } catch (_: IllegalArgumentException) {
            stopSelf()
        } catch (_: WindowManager.BadTokenException) {
            stopSelf()
        }
    }

    private fun repositionForDisplayChange() {
        if (overlayRoot == null || !::windowManager.isInitialized) return
        mainHandler.post {
            if (overlayRoot == null) return@post
            safeBounds = readSafeBounds()
            val params = layoutParams ?: return@post
            val preferences = getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
            val yFraction = preferences.getFloat(KEY_Y_FRACTION, 0.5f).coerceIn(0f, 1f)
            params.x = if (preferences.getBoolean(KEY_RIGHT_EDGE, true)) {
                (safeBounds.right - outerSizePx).coerceAtLeast(safeBounds.left)
            } else safeBounds.left
            params.y = safeBounds.top + ((safeBounds.height - outerSizePx).coerceAtLeast(0) * yFraction).roundToInt()
            val position = clampBubblePosition(params.x, params.y, safeBounds, outerSizePx)
            params.x = position.x
            params.y = position.y
            updateOverlayLayout()
        }
    }

    private fun publishState(enabled: Boolean) {
        setEnabled(this, enabled)
        sendBroadcast(
            Intent(ACTION_STATE_CHANGED).setPackage(packageName).putExtra(EXTRA_ENABLED, enabled),
        )
    }

    private fun savePosition(position: BubblePosition) {
        val range = (safeBounds.height - outerSizePx).coerceAtLeast(1)
        val fraction = ((position.y - safeBounds.top).toFloat() / range).coerceIn(0f, 1f)
        getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_RIGHT_EDGE, position.x != safeBounds.left)
            .putFloat(KEY_Y_FRACTION, fraction)
            .apply()
    }

    private fun readSafeBounds(): OverlayBounds {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val metrics = windowManager.currentWindowMetrics
            val insets = metrics.windowInsets.getInsets(
                WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout(),
            )
            return OverlayBounds(
                metrics.bounds.left + insets.left,
                metrics.bounds.top + insets.top,
                metrics.bounds.right - insets.right,
                metrics.bounds.bottom - insets.bottom,
            )
        }

        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        windowManager.defaultDisplay.getRealMetrics(metrics)
        return OverlayBounds(
            0,
            dimensionResource("status_bar_height"),
            metrics.widthPixels,
            (metrics.heightPixels - dimensionResource("navigation_bar_height")).coerceAtLeast(0),
        )
    }

    private fun dimensionResource(name: String): Int {
        val id = resources.getIdentifier(name, "dimen", "android")
        return if (id == 0) 0 else resources.getDimensionPixelSize(id)
    }

    private fun openAssistantEntry() {
        val intent = Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(MainActivity.EXTRA_SHOW_ASSISTANT_ENTRY, true)
        try {
            startActivity(intent)
            stopSelf()
        } catch (_: SecurityException) {
            publishState(true)
        } catch (_: android.content.ActivityNotFoundException) {
            publishState(true)
        }
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Floating Assistant", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Shows when the SHIVORA floating assistant is enabled."
            },
        )
    }

    private fun startAsForeground() {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(MainActivity.EXTRA_SHOW_ASSISTANT_ENTRY, true)
        val openPendingIntent = PendingIntent.getActivity(
            this,
            REQUEST_OPEN,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val disableIntent = Intent(this, FloatingAssistantService::class.java).setAction(ACTION_DISABLE)
        val disablePendingIntent = PendingIntent.getService(
            this,
            REQUEST_DISABLE,
            disableIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("SHIVORA Floating Assistant is on")
            .setContentText("Tap the SHIVORA button or disable the assistant.")
            .setContentIntent(openPendingIntent)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(0, "Disable", disablePendingIntent)
            .build()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

    private inner class BubbleGlyphView(context: Context) : View(context) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        init {
            setLayerType(View.LAYER_TYPE_SOFTWARE, null)
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val radius = minOf(width, height) / 2f - dp(2)
            val centerX = width / 2f
            val centerY = height / 2f
            paint.color = GRAPHITE
            paint.style = Paint.Style.FILL
            paint.setShadowLayer(dp(5).toFloat(), 0f, dp(2).toFloat(), 0x66000000)
            canvas.drawCircle(centerX, centerY, radius, paint)
            paint.clearShadowLayer()
            paint.color = 0xFF526366.toInt()
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = dp(1).toFloat()
            canvas.drawCircle(centerX, centerY, radius - dp(1).toFloat() / 2f, paint)
            paint.style = Paint.Style.FILL
            paint.color = PEARL
            paint.textAlign = Paint.Align.CENTER
            paint.typeface = Typeface.create("serif", Typeface.NORMAL)
            paint.textSize = dp(27).toFloat()
            canvas.drawText("S", centerX, centerY + dp(9), paint)
            paint.color = TEAL
            canvas.drawCircle(centerX + dp(12).toFloat(), centerY + dp(13).toFloat(), dp(3).toFloat(), paint)
        }
    }

    companion object {
        const val ACTION_DISABLE = "com.shivain.shivora.overlay.DISABLE"
        const val ACTION_STATE_CHANGED = "com.shivain.shivora.overlay.STATE_CHANGED"
        const val EXTRA_ENABLED = "enabled"
        private const val CHANNEL_ID = "shivora_floating_assistant"
        private const val NOTIFICATION_ID = 42
        private const val REQUEST_OPEN = 41
        private const val REQUEST_DISABLE = 42
        private const val PREFERENCES = "shivora_overlay_assistant"
        private const val KEY_ENABLED = "enabled"
        private const val KEY_RIGHT_EDGE = "right_edge"
        private const val KEY_Y_FRACTION = "y_fraction"
        private const val PERMISSION_CHECK_INTERVAL_MS = 3_000L
        private const val GRAPHITE = 0xFF171D1F.toInt()
        private const val PEARL = 0xFFF1F0ED.toInt()
        private const val TEAL = 0xFF79D8D1.toInt()

        fun isEnabled(context: Context): Boolean =
            Settings.canDrawOverlays(context)
                && context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, false)

        fun setEnabled(context: Context, enabled: Boolean) {
            context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit()
                .putBoolean(KEY_ENABLED, enabled)
                .apply()
        }
    }
}
