package com.shivain.shivora.reminders

import java.time.DateTimeException
import java.time.LocalDateTime
import java.time.ZoneId

data class ResolvedReminderTime(
    val triggerAtMillis: Long?,
    val error: String?,
)

object ReminderTimePolicy {
    fun resolveAfterSystemTimeChange(
        localDateTime: String,
        currentZone: ZoneId,
        nowMillis: Long,
    ): ResolvedReminderTime {
        return try {
            val local = LocalDateTime.parse(localDateTime)
            val offsets = currentZone.rules.getValidOffsets(local)
            if (offsets.isEmpty()) {
                ResolvedReminderTime(null, "The reminder time no longer exists in the device timezone.")
            } else if (offsets.size > 1) {
                ResolvedReminderTime(null, "The reminder time is ambiguous in the device timezone.")
            } else {
                val triggerAtMillis = local.atZone(currentZone).toInstant().toEpochMilli()
                if (triggerAtMillis <= nowMillis) {
                    ResolvedReminderTime(null, "The reminder time has passed.")
                } else {
                    ResolvedReminderTime(triggerAtMillis, null)
                }
            }
        } catch (_: DateTimeException) {
            ResolvedReminderTime(null, "The stored reminder date or time is invalid.")
        } catch (_: ArithmeticException) {
            ResolvedReminderTime(null, "The stored reminder timestamp is outside the supported range.")
        }
    }
}
