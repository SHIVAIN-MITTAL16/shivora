package com.shivain.shivora.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.database.sqlite.SQLiteException
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class ReminderActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra(EXTRA_REMINDER_ID) ?: return
        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val engine = ReminderEngine(context)
                val result = when (intent.action) {
                    ACTION_SNOOZE -> engine.snooze(id, SNOOZE_MINUTES)
                    ACTION_COMPLETE -> engine.complete(id)
                    else -> return@launch
                }
                if (!result.ok) Log.w(TAG, "Reminder action did not complete: ${result.error}")
            } catch (error: SQLiteException) {
                Log.e(TAG, "Reminder action could not access persistent storage.", error)
            } catch (error: SecurityException) {
                Log.e(TAG, "Android blocked a reminder action.", error)
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        const val ACTION_SNOOZE = "com.shivain.shivora.action.SNOOZE_REMINDER"
        const val ACTION_COMPLETE = "com.shivain.shivora.action.COMPLETE_REMINDER"
        const val EXTRA_REMINDER_ID = "reminder_id"
        private const val SNOOZE_MINUTES = 10
        private const val TAG = "ShivoraReminder"
    }
}
