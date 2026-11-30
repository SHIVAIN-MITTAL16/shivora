package com.shivain.shivora.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.database.sqlite.SQLiteException
import android.os.Build
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class ReminderAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_DELIVER) return
        val id = intent.getStringExtra(EXTRA_REMINDER_ID) ?: return
        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val engine = ReminderEngine(context)
                val delivery = engine.deliver(id)
                if (delivery.shouldSpeak) {
                    try {
                        val service = Intent(context, ReminderSpeechService::class.java)
                            .putExtra(ReminderSpeechService.EXTRA_REMINDER_ID, id)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            context.startForegroundService(service)
                        } else {
                            context.startService(service)
                        }
                    } catch (error: IllegalStateException) {
                        engine.recordSpeechResult(id, false, "Background speech could not start.")
                        Log.w(TAG, "Speech service was not allowed to start.", error)
                    } catch (error: SecurityException) {
                        engine.recordSpeechResult(id, false, "Background speech permission was unavailable.")
                        Log.w(TAG, "Speech service permission was unavailable.", error)
                    }
                } else if (delivery.error != null) {
                    Log.w(TAG, "Reminder delivery did not complete: ${delivery.error}")
                }
            } catch (error: SQLiteException) {
                Log.e(TAG, "Reminder delivery could not access persistent storage.", error)
            } catch (error: SecurityException) {
                Log.e(TAG, "Android blocked reminder delivery.", error)
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        const val ACTION_DELIVER = "com.shivain.shivora.action.DELIVER_REMINDER"
        const val EXTRA_REMINDER_ID = "reminder_id"
        private const val TAG = "ShivoraReminder"
    }
}
