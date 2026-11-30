package com.shivain.shivora.reminders

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build

interface ReminderAlarmScheduler {
    fun schedule(id: String, triggerAtMillis: Long): String
    fun cancel(id: String)
    fun canScheduleExactAlarms(): Boolean
}

class ReminderScheduler(context: Context) : ReminderAlarmScheduler {
    private val appContext = context.applicationContext
    private val alarmManager = appContext.getSystemService(AlarmManager::class.java)

    override fun schedule(id: String, triggerAtMillis: Long): String {
        val pendingIntent = pendingIntent(id)
        if (canScheduleExactAlarms()) {
            try {
                alarmManager.setExactAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAtMillis,
                    pendingIntent,
                )
                return AlarmPrecision.EXACT
            } catch (_: SecurityException) {
                // Permission can be revoked between checking it and scheduling.
            }
        }

        alarmManager.setAndAllowWhileIdle(
            AlarmManager.RTC_WAKEUP,
            triggerAtMillis,
            pendingIntent,
        )
        return AlarmPrecision.INEXACT
    }

    override fun cancel(id: String) {
        alarmManager.cancel(pendingIntent(id))
    }

    override fun canScheduleExactAlarms(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()

    private fun pendingIntent(id: String): PendingIntent {
        val intent = Intent(appContext, ReminderAlarmReceiver::class.java)
            .setAction(ReminderAlarmReceiver.ACTION_DELIVER)
            .setData(Uri.parse("shivora-reminder://alarm/$id"))
            .putExtra(ReminderAlarmReceiver.EXTRA_REMINDER_ID, id)
        return PendingIntent.getBroadcast(
            appContext,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
