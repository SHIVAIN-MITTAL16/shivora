package com.shivain.shivora.reminders

import java.time.DateTimeException
import java.time.OffsetDateTime
import java.time.ZoneId

object ReminderValidator {
    private val idPattern = Regex("^[A-Za-z0-9._:-]{1,80}$")
    private val offsetTimestampPattern = Regex(
        "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(?::\\d{2}(?:\\.\\d{1,9})?)?(?:Z|[+-]\\d{2}:\\d{2})$",
    )

    fun validate(input: ReminderInput, nowMillis: Long): ReminderValidationResult {
        if (!idPattern.matches(input.id)) {
            return ReminderValidationResult(null, "The reminder identifier is invalid.")
        }

        val title = input.title.trim()
        if (title.isEmpty() || title.length > 160 || title.any(Char::isISOControl)) {
            return ReminderValidationResult(null, "Reminder titles must contain 1 to 160 printable characters.")
        }
        if (!offsetTimestampPattern.matches(input.timestamp)) {
            return ReminderValidationResult(null, "The reminder time must include a valid local timestamp and timezone offset.")
        }
        if (input.timeZone.length !in 1..64) {
            return ReminderValidationResult(null, "The device timezone is invalid.")
        }
        val recurrence = input.recurrence ?: ReminderRecurrence.NONE
        if (recurrence !in setOf(ReminderRecurrence.NONE, ReminderRecurrence.DAILY)) {
            return ReminderValidationResult(null, "The reminder recurrence is not supported.")
        }

        return try {
            val dateTime = OffsetDateTime.parse(input.timestamp)
            val zone = ZoneId.of(input.timeZone)
            val localDateTime = dateTime.toLocalDateTime()
            val validOffsets = zone.rules.getValidOffsets(localDateTime)
            if (localDateTime.year !in 2000..2100) {
                ReminderValidationResult(null, "The reminder date is outside the supported range.")
            } else if (validOffsets.isEmpty()) {
                ReminderValidationResult(null, "That local time does not exist in the device timezone.")            } else if (dateTime.offset !in validOffsets) {
                ReminderValidationResult(null, "The timestamp does not match the device timezone.")
            } else {
                val triggerAtMillis = dateTime.toInstant().toEpochMilli()
                if (triggerAtMillis <= nowMillis) {
                    ReminderValidationResult(null, "The reminder time has already passed.")
                } else {
                    ReminderValidationResult(
                        ValidatedReminderInput(
                            id = input.id,
                            title = title,
                            triggerAtMillis = triggerAtMillis,
                            localDateTime = localDateTime.toString(),
                            timeZone = zone.id,
                            speechRequested = input.speechRequested,
                            recurrence = recurrence,
                        ),
                        null,
                    )
                }
            }
        } catch (_: DateTimeException) {
            ReminderValidationResult(null, "The reminder date, time, or timezone is invalid.")
        } catch (_: ArithmeticException) {
            ReminderValidationResult(null, "The reminder timestamp is outside the supported range.")
        }
    }
}
