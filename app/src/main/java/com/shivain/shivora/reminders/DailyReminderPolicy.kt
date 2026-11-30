package com.shivain.shivora.reminders

import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId

data class DailyReminderOccurrence(val triggerAtMillis: Long, val localDateTime: String)

object ReminderRecurrencePolicy {
    fun nextDaily(localDateTime: String, timeZone: String, nowMillis: Long): DailyReminderOccurrence? = try {
        val zone = ZoneId.of(timeZone)
        var candidate = LocalDateTime.parse(localDateTime).plusDays(1)
        repeat(370) {
            val offsets = zone.rules.getValidOffsets(candidate)
            if (offsets.isNotEmpty()) {
                val trigger = candidate.atOffset(offsets.first()).toInstant().toEpochMilli()
                if (trigger > nowMillis) return DailyReminderOccurrence(trigger, candidate.toString())
            }
            candidate = candidate.plusDays(1)
        }
        null
    } catch (_: Exception) {
        null
    }
}
