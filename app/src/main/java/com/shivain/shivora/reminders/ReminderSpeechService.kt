package com.shivain.shivora.reminders

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.database.sqlite.SQLiteException
import android.os.Build
import android.os.IBinder
import android.util.Log
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.app.NotificationCompat
import com.shivain.shivora.MainActivity
import java.util.ArrayDeque
import java.util.Locale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class ReminderSpeechService : Service(), TextToSpeech.OnInitListener {
    private val engine by lazy { ReminderEngine(applicationContext) }
    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val queue = ArrayDeque<ReminderRecord>()
    private var textToSpeech: TextToSpeech? = null
    private var currentId: String? = null
    private var latestStartId = 0
    private var initialized = false

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        latestStartId = startId
        val id = intent?.getStringExtra(EXTRA_REMINDER_ID)
        if (id.isNullOrBlank()) {
            stopIfIdle()
            return START_NOT_STICKY
        }
        try {
            startInForeground()
        } catch (error: SecurityException) {
            failSpeechStartup(id, "Android did not allow read-aloud to start.", error)
            return START_NOT_STICKY
        } catch (error: IllegalStateException) {
            failSpeechStartup(id, "Android could not start read-aloud.", error)
            return START_NOT_STICKY
        }
        ioScope.launch {
            val record = try {
                engine.list().firstOrNull { it.id == id }
            } catch (error: SQLiteException) {
                Log.e(TAG, "Read-aloud could not access reminder storage.", error)
                null
            }
            withContext(Dispatchers.Main) {
                if (
                    record == null
                    || (record.status != ReminderStatus.DELIVERED
                        && !(record.recurrence == ReminderRecurrence.DAILY && record.status == ReminderStatus.SCHEDULED))
                    || !record.speechRequested
                ) {
                    stopIfIdle()
                    return@withContext
                }

                queue.addLast(record)
                if (textToSpeech == null) textToSpeech = TextToSpeech(this@ReminderSpeechService, this@ReminderSpeechService)
                if (initialized) speakNext()
            }
        }
        return START_NOT_STICKY
    }

    override fun onInit(status: Int) {
        if (status != TextToSpeech.SUCCESS) {
            val error = "The installed text-to-speech engine did not initialize."
            val records = buildList {
                currentId?.let(::add)
                currentId = null
                while (queue.isNotEmpty()) add(queue.removeFirst().id)
            }
            ioScope.launch {
                records.forEach { recordSpeechResultSafely(it, false, error) }
                withContext(Dispatchers.Main) { stopIfIdle() }
            }
            return
        }
        initialized = true
        textToSpeech?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) = Unit

            override fun onDone(utteranceId: String?) {
                finishCurrent(true)
            }

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                finishCurrent(false, "Text-to-speech could not complete the reminder.")
            }

            override fun onError(utteranceId: String?, errorCode: Int) {
                finishCurrent(false, "Text-to-speech could not complete the reminder.")
            }
        })
        speakNext()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        textToSpeech?.stop()
        textToSpeech?.shutdown()
        textToSpeech = null
        ioScope.coroutineContext[Job]?.cancel()
        super.onDestroy()
    }

    private fun startInForeground() {
        val notification = buildForegroundNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                ReminderEngine.SPEECH_NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
            )
        } else {
            startForeground(ReminderEngine.SPEECH_NOTIFICATION_ID, notification)
        }
    }

    private fun speakNext() {
        if (!initialized || currentId != null) return
        val record = if (queue.isEmpty()) null else queue.removeFirst()
        if (record == null) {
            stopIfIdle()
            return
        }

        val tts = textToSpeech ?: return
        val languageResult = tts.setLanguage(Locale.getDefault())
        if (
            languageResult == TextToSpeech.LANG_MISSING_DATA
            || languageResult == TextToSpeech.LANG_NOT_SUPPORTED
        ) {
            recordSpeech(record.id, false, "The installed speech voice does not support this language.")
            return
        }

        currentId = record.id
        val result = tts.speak(
            record.title,
            TextToSpeech.QUEUE_FLUSH,
            null,
            "shivora-reminder:${record.id}",
        )
        if (result == TextToSpeech.ERROR) {
            finishCurrent(false, "Text-to-speech rejected the reminder.")
        }
    }

    private fun finishCurrent(succeeded: Boolean, error: String? = null) {
        val id = currentId
        currentId = null
        if (id != null) {
            recordSpeech(id, succeeded, error)
        } else {
            speakNext()
        }
    }

    private fun recordSpeech(id: String, succeeded: Boolean, error: String? = null) {
        ioScope.launch {
            recordSpeechResultSafely(id, succeeded, error)
            withContext(Dispatchers.Main) { speakNext() }
        }
    }

    private fun recordSpeechResultSafely(id: String, succeeded: Boolean, error: String?) {
        try {
            engine.recordSpeechResult(id, succeeded, error)
        } catch (storageError: SQLiteException) {
            Log.e(TAG, "Read-aloud status could not be saved.", storageError)
        }
    }

    private fun failSpeechStartup(id: String, message: String, error: Exception) {
        Log.w(TAG, message, error)
        ioScope.launch {
            recordSpeechResultSafely(id, false, message)
            withContext(Dispatchers.Main) { stopIfIdle() }
        }
    }

    private fun stopIfIdle() {
        if (queue.isNotEmpty() || currentId != null) return
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelfResult(latestStartId)
    }

    private fun buildForegroundNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val contentIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, ReminderEngine.CHANNEL_SPEECH)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("SHIVORA")
            .setContentText("Speaking a reminder")
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    companion object {
        const val EXTRA_REMINDER_ID = "reminder_id"
        private const val TAG = "ShivoraSpeech"
    }
}
