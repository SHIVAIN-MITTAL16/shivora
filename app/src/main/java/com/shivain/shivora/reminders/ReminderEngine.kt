package com.shivain.shivora.reminders

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.shivain.shivora.MainActivity
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId

data class ReminderOperationResult(
    val ok: Boolean,
    val error: String? = null,
    val record: ReminderRecord? = null,
)

data class ReminderDeliveryResult(
    val shouldSpeak: Boolean = false,
    val error: String? = null,
)

class ReminderEngine(
    context: Context,
    private val store: ReminderStore = ReminderDatabase(context.applicationContext),
    private val scheduler: ReminderAlarmScheduler = ReminderScheduler(context.applicationContext),
) {
    private val appContext = context.applicationContext

    fun ensureNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = appContext.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_REMINDERS,
                "Reminders",
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = "Scheduled reminders you create in SHIVORA."
            },
        )
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_SPEECH,
                "Spoken reminders",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Temporary notification while SHIVORA reads an opted-in reminder aloud."
            },
        )
    }

    private fun schedulingFailure(record: ReminderRecord, message: String): ReminderOperationResult {
        scheduler.cancel(record.id)
        val failed = record.copy(
            status = ReminderStatus.NEEDS_ATTENTION,
            updatedAtMillis = System.currentTimeMillis(),
            error = message,
        )
        store.upsert(failed)
        return ReminderOperationResult(false, message, failed)
    }

    fun schedule(input: ReminderInput, updateOnly: Boolean, nowMillis: Long = System.currentTimeMillis()): ReminderOperationResult {
        val validation = ReminderValidator.validate(input, nowMillis)
        val validated = validation.value
            ?: return ReminderOperationResult(false, validation.error)
        val existing = store.get(validated.id)
        if (updateOnly && existing == null) {
            return ReminderOperationResult(false, "That reminder could not be found.")
        }

        ensureNotificationChannels()
        val speechRequested = validated.speechRequested ?: existing?.speechRequested ?: false
        val timestamp = System.currentTimeMillis()
        val base = ReminderRecord(
            id = validated.id,
            title = validated.title,
            triggerAtMillis = validated.triggerAtMillis,
            localDateTime = validated.localDateTime,
            timeZone = validated.timeZone,
            status = ReminderStatus.SCHEDULED,
            precision = AlarmPrecision.INEXACT,
            snoozed = false,
            speechRequested = speechRequested,
            speechStatus = if (speechRequested) SpeechStatus.PENDING else SpeechStatus.NOT_REQUESTED,
            createdAtMillis = existing?.createdAtMillis ?: timestamp,
            updatedAtMillis = timestamp,
            deliveredAtMillis = null,
            error = null,
            recurrence = validated.recurrence,
        )

        if (!notificationsAllowed()) {
            scheduler.cancel(validated.id)
            val blocked = base.copy(
                status = ReminderStatus.PERMISSION_BLOCKED,
                error = "Notification permission is off.",
            )
            store.upsert(blocked)
            return ReminderOperationResult(true, record = blocked)
        }

        store.upsert(base)
        return try {
            val precision = scheduler.schedule(validated.id, validated.triggerAtMillis)
            val scheduled = base.copy(
                precision = precision,
                updatedAtMillis = System.currentTimeMillis(),
            )
            store.upsert(scheduled)
            ReminderOperationResult(true, record = scheduled)
        } catch (error: SecurityException) {
            schedulingFailure(base, "Android could not schedule this reminder. Check alarm access and try again.")
        } catch (error: IllegalStateException) {
            schedulingFailure(base, "Android could not schedule this reminder. Try again.")
        }
    }

    fun list(): List<ReminderRecord> = store.all()

    fun cancel(id: String): ReminderOperationResult {
        val current = store.get(id) ?: return ReminderOperationResult(false, "That reminder could not be found.")
        scheduler.cancel(id)
        val cancelled = current.copy(
            status = ReminderStatus.CANCELLED,
            updatedAtMillis = System.currentTimeMillis(),
            error = null,
        )
        store.upsert(cancelled)
        cancelPostedNotification(id)
        return ReminderOperationResult(true, record = cancelled)
    }

    fun complete(id: String): ReminderOperationResult {
        val current = store.get(id) ?: return ReminderOperationResult(false, "That reminder could not be found.")
        scheduler.cancel(id)
        val completed = current.copy(
            status = ReminderStatus.COMPLETED,
            updatedAtMillis = System.currentTimeMillis(),
            error = null,
        )
        store.upsert(completed)
        cancelPostedNotification(id)
        return ReminderOperationResult(true, record = completed)
    }

    fun delete(id: String): ReminderOperationResult {
        if (store.get(id) == null) return ReminderOperationResult(false, "That reminder could not be found.")
        scheduler.cancel(id)
        store.delete(id)
        cancelPostedNotification(id)
        return ReminderOperationResult(true)
    }

    fun snooze(id: String, minutes: Int, nowMillis: Long = System.currentTimeMillis()): ReminderOperationResult {
        if (minutes !in MIN_SNOOZE_MINUTES..MAX_SNOOZE_MINUTES) {
            return ReminderOperationResult(false, "Snooze must be between 5 and 60 minutes.")
        }
        val current = store.get(id) ?: return ReminderOperationResult(false, "That reminder could not be found.")
        if (current.status != ReminderStatus.DELIVERED) {
            return ReminderOperationResult(false, "Only a delivered reminder can be snoozed.")
        }
        if (!notificationsAllowed()) {
            return ReminderOperationResult(false, "Notification permission is off.")
        }

        val triggerAtMillis = nowMillis + minutes * 60_000L
        val zone = ZoneId.systemDefault()
        val localDateTime = LocalDateTime.ofInstant(Instant.ofEpochMilli(triggerAtMillis), zone)
        val snoozed = current.copy(
            triggerAtMillis = triggerAtMillis,
            localDateTime = localDateTime.toString(),
            timeZone = zone.id,
            status = ReminderStatus.SCHEDULED,
            precision = AlarmPrecision.INEXACT,
            snoozed = true,
            speechStatus = if (current.speechRequested) SpeechStatus.PENDING else SpeechStatus.NOT_REQUESTED,
            deliveredAtMillis = null,
            updatedAtMillis = nowMillis,
            error = null,
        )
        store.upsert(snoozed)
        return try {
            val precision = scheduler.schedule(id, triggerAtMillis)
            val scheduled = snoozed.copy(precision = precision)
            store.upsert(scheduled)
            cancelPostedNotification(id)
            ReminderOperationResult(true, record = scheduled)
        } catch (error: SecurityException) {
            val failed = snoozed.copy(
                status = ReminderStatus.NEEDS_ATTENTION,
                error = "Android could not schedule the snoozed reminder.",
            )
            store.upsert(failed)
            ReminderOperationResult(false, failed.error, failed)
        } catch (error: IllegalStateException) {
            val failed = snoozed.copy(
                status = ReminderStatus.NEEDS_ATTENTION,
                error = "Android could not schedule the snoozed reminder.",
            )
            store.upsert(failed)
            ReminderOperationResult(false, failed.error, failed)
        }
    }

    fun setSpeechRequested(id: String, requested: Boolean): ReminderOperationResult {
        val current = store.get(id) ?: return ReminderOperationResult(false, "That reminder could not be found.")
        if (current.status != ReminderStatus.SCHEDULED) {
            return ReminderOperationResult(false, "Read-aloud can only be changed before the reminder is delivered.")
        }
        val updated = current.copy(
            speechRequested = requested,
            speechStatus = if (requested) SpeechStatus.PENDING else SpeechStatus.NOT_REQUESTED,
            updatedAtMillis = System.currentTimeMillis(),
        )
        store.upsert(updated)
        return ReminderOperationResult(true, record = updated)
    }

    fun deliver(id: String, nowMillis: Long = System.currentTimeMillis()): ReminderDeliveryResult {
        val current = store.get(id) ?: return ReminderDeliveryResult(error = "The scheduled reminder no longer exists.")
        if (current.status != ReminderStatus.SCHEDULED) return ReminderDeliveryResult()
        if (current.triggerAtMillis > nowMillis) {
            return try {
                val precision = scheduler.schedule(id, current.triggerAtMillis)
                store.upsert(current.copy(precision = precision, updatedAtMillis = nowMillis))
                ReminderDeliveryResult()
            } catch (error: SecurityException) {
                markNeedsAttention(current, "Android could not restore this reminder.")
                ReminderDeliveryResult(error = "Android could not restore this reminder.")
            } catch (error: IllegalStateException) {
                markNeedsAttention(current, "Android could not restore this reminder.")
                ReminderDeliveryResult(error = "Android could not restore this reminder.")
            }
        }
        if (!notificationsAllowed()) {
            scheduler.cancel(id)
            store.upsert(
                current.copy(
                    status = ReminderStatus.PERMISSION_BLOCKED,
                    updatedAtMillis = nowMillis,
                    error = "Notification permission is off.",
                ),
            )
            return ReminderDeliveryResult(error = "Notification permission is off.")
        }

        return try {
            ensureNotificationChannels()
            NotificationManagerCompat.from(appContext).notify(
                notificationTag(id),
                NOTIFICATION_ID,
                buildReminderNotification(current),
            )
            val speechCanRun = current.speechRequested && current.precision == AlarmPrecision.EXACT
            val delivered = current.copy(
                    status = ReminderStatus.DELIVERED,
                    snoozed = false,
                    deliveredAtMillis = nowMillis,
                    speechStatus = when {
                        !current.speechRequested -> SpeechStatus.NOT_REQUESTED
                        speechCanRun -> SpeechStatus.PENDING
                        else -> SpeechStatus.NOT_AVAILABLE
                    },
                    updatedAtMillis = nowMillis,
                    error = null,
                )
            if (current.recurrence == ReminderRecurrence.DAILY) {
                val next = ReminderRecurrencePolicy.nextDaily(current.localDateTime, current.timeZone, nowMillis)
                    ?: run {
                        store.upsert(delivered.copy(status = ReminderStatus.NEEDS_ATTENTION, error = "The next daily reminder time could not be calculated."))
                        return ReminderDeliveryResult(error = "The next daily reminder time could not be calculated.")
                    }
                return try {
                    val precision = scheduler.schedule(id, next.triggerAtMillis)
                    store.upsert(delivered.copy(
                        status = ReminderStatus.SCHEDULED,
                        precision = precision,
                        triggerAtMillis = next.triggerAtMillis,
                        localDateTime = next.localDateTime,
                        updatedAtMillis = nowMillis,
                    ))
                    ReminderDeliveryResult(shouldSpeak = speechCanRun)
                } catch (error: SecurityException) {
                    store.upsert(delivered.copy(status = ReminderStatus.NEEDS_ATTENTION, error = "Today's alert was delivered, but Android could not schedule the next daily reminder."))
                    ReminderDeliveryResult(shouldSpeak = speechCanRun, error = "Android could not schedule the next daily reminder.")
                } catch (error: IllegalStateException) {
                    store.upsert(delivered.copy(status = ReminderStatus.NEEDS_ATTENTION, error = "Today's alert was delivered, but Android could not schedule the next daily reminder."))
                    ReminderDeliveryResult(shouldSpeak = speechCanRun, error = "Android could not schedule the next daily reminder.")
                }
            }
            store.upsert(delivered)
            ReminderDeliveryResult(shouldSpeak = speechCanRun)
        } catch (error: SecurityException) {
            store.upsert(
                current.copy(
                    status = ReminderStatus.PERMISSION_BLOCKED,
                    updatedAtMillis = nowMillis,
                    error = "Android blocked the reminder notification.",
                ),
            )
            ReminderDeliveryResult(error = "Android blocked the reminder notification.")
        }
    }

    fun recordSpeechResult(id: String, succeeded: Boolean, error: String? = null) {
        val current = store.get(id) ?: return
        if ((current.status != ReminderStatus.DELIVERED && !(current.recurrence == ReminderRecurrence.DAILY && current.status == ReminderStatus.SCHEDULED)) || !current.speechRequested) return
        store.upsert(
            current.copy(
                speechStatus = if (succeeded) SpeechStatus.SPOKEN else SpeechStatus.FAILED,
                updatedAtMillis = System.currentTimeMillis(),
                error = if (succeeded) null else error ?: "Text-to-speech did not confirm playback.",
            ),
        )
    }

    fun rescheduleAfterSystemChange(nowMillis: Long = System.currentTimeMillis()) {
        val zone = ZoneId.systemDefault()
        for (current in store.all()) {
            if (current.status != ReminderStatus.SCHEDULED && current.status != ReminderStatus.PERMISSION_BLOCKED) continue
            if (current.status == ReminderStatus.PERMISSION_BLOCKED && !notificationsAllowed()) continue

            val resolved = ReminderTimePolicy.resolveAfterSystemTimeChange(
                current.localDateTime,
                zone,
                nowMillis,
            )
            val triggerAt = resolved.triggerAtMillis
            if (triggerAt == null) {
                if (current.recurrence == ReminderRecurrence.DAILY && resolved.error == "The reminder time has passed.") {
                    val next = ReminderRecurrencePolicy.nextDaily(current.localDateTime, zone.id, nowMillis)
                    if (next != null && notificationsAllowed()) {
                        try {
                            val precision = scheduler.schedule(current.id, next.triggerAtMillis)
                            store.upsert(current.copy(
                                status = ReminderStatus.SCHEDULED,
                                precision = precision,
                                triggerAtMillis = next.triggerAtMillis,
                                localDateTime = next.localDateTime,
                                timeZone = zone.id,
                                updatedAtMillis = nowMillis,
                                error = null,
                            ))
                            continue
                        } catch (_: SecurityException) {
                            // Mark below; do not silently claim the next alert is armed.
                        } catch (_: IllegalStateException) {
                            // Mark below; do not silently claim the next alert is armed.
                        }
                    }
                }
                scheduler.cancel(current.id)
                val state = if (resolved.error == "The reminder time has passed.")
                    ReminderStatus.MISSED
                else
                    ReminderStatus.NEEDS_ATTENTION
                store.upsert(
                    current.copy(
                        status = state,
                        timeZone = zone.id,
                        updatedAtMillis = nowMillis,
                        error = resolved.error,
                    ),
                )
                continue
            }

            if (!notificationsAllowed()) {
                scheduler.cancel(current.id)
                store.upsert(
                    current.copy(
                        status = ReminderStatus.PERMISSION_BLOCKED,
                        timeZone = zone.id,
                        triggerAtMillis = triggerAt,
                        updatedAtMillis = nowMillis,
                        error = "Notification permission is off.",
                    ),
                )
                continue
            }

            try {
                val precision = scheduler.schedule(current.id, triggerAt)
                store.upsert(
                    current.copy(
                        status = ReminderStatus.SCHEDULED,
                        precision = precision,
                        timeZone = zone.id,
                        triggerAtMillis = triggerAt,
                        updatedAtMillis = nowMillis,
                        error = null,
                    ),
                )
            } catch (error: SecurityException) {
                markNeedsAttention(current, "Android could not restore this reminder.")
            } catch (error: IllegalStateException) {
                markNeedsAttention(current, "Android could not restore this reminder.")
            }
        }
    }

    fun notificationsAllowed(): Boolean {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(appContext, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) return false
        if (!NotificationManagerCompat.from(appContext).areNotificationsEnabled()) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = appContext.getSystemService(NotificationManager::class.java)
                .getNotificationChannel(CHANNEL_REMINDERS)
            if (channel != null && channel.importance == NotificationManager.IMPORTANCE_NONE) return false
        }
        return true
    }

    fun exactAlarmsAllowed(): Boolean = scheduler.canScheduleExactAlarms()

    private fun markNeedsAttention(record: ReminderRecord, message: String) {
        store.upsert(
            record.copy(
                status = ReminderStatus.NEEDS_ATTENTION,
                updatedAtMillis = System.currentTimeMillis(),
                error = message,
            ),
        )
    }

    private fun buildReminderNotification(record: ReminderRecord): Notification {
        val openIntent = Intent(appContext, MainActivity::class.java)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .setData(Uri.parse("shivora-reminder://open/${record.id}"))
        val openPendingIntent = PendingIntent.getActivity(
            appContext,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val completePendingIntent = actionPendingIntent(record.id, ReminderActionReceiver.ACTION_COMPLETE)
        val notification = NotificationCompat.Builder(appContext, CHANNEL_REMINDERS)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("SHIVORA reminder")
            .setContentText(record.title)
            .setStyle(NotificationCompat.BigTextStyle().bigText(record.title))
            .setContentIntent(openPendingIntent)
            .setAutoCancel(false)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .addAction(0, "Complete", completePendingIntent)
        if (record.recurrence != ReminderRecurrence.DAILY) {
            val snoozePendingIntent = actionPendingIntent(record.id, ReminderActionReceiver.ACTION_SNOOZE)
            notification.addAction(0, "Snooze 10 min", snoozePendingIntent)
        }
        return notification.build()
    }

    private fun actionPendingIntent(id: String, action: String): PendingIntent {
        val intent = Intent(appContext, ReminderActionReceiver::class.java)
            .setAction(action)
            .setData(Uri.parse("shivora-reminder://$action/$id"))
            .putExtra(ReminderActionReceiver.EXTRA_REMINDER_ID, id)
        return PendingIntent.getBroadcast(
            appContext,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun cancelPostedNotification(id: String) {
        NotificationManagerCompat.from(appContext).cancel(notificationTag(id), NOTIFICATION_ID)
    }

    companion object {
        const val CHANNEL_REMINDERS = "shivora_reminders"
        const val CHANNEL_SPEECH = "shivora_reminder_speech"
        const val NOTIFICATION_ID = 1
        const val SPEECH_NOTIFICATION_ID = 2
        private const val MIN_SNOOZE_MINUTES = 5
        private const val MAX_SNOOZE_MINUTES = 60

        fun notificationTag(id: String): String = "reminder:$id"
    }
}
