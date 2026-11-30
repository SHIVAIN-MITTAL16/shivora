package com.shivain.shivora.reminders

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ReminderLogicTest {
    @Test
    fun dailyRecurrenceKeepsTheUserLocalClockTimeAndFindsTheNextFutureDay() {
        val zone = ZoneId.of("Asia/Kolkata")
        val scheduled = LocalDateTime.of(2026, 11, 30, 20, 0)
        val now = scheduled.atZone(zone).toInstant().toEpochMilli()
        val next = ReminderRecurrencePolicy.nextDaily(scheduled.toString(), zone.id, now)
        assertNotNull(next)
        assertEquals(scheduled.plusDays(1).toString(), next?.localDateTime)
        assertEquals(scheduled.plusDays(1).atZone(zone).toInstant().toEpochMilli(), next?.triggerAtMillis)
    }

    @Test
    fun dailyRecurrenceRejectsMalformedStoredTimesSafely() {
        assertNull(ReminderRecurrencePolicy.nextDaily("bad-time", "UTC", 0))
    }

    @Test
    fun validatorOnlyAcceptsSupportedRecurrenceValues() {
        val future = Instant.ofEpochMilli(System.currentTimeMillis() + 3_600_000).atOffset(ZoneOffset.UTC)
        val daily = ReminderValidator.validate(
            ReminderInput("medicine-1", "Take prescribed medicine", future.toString(), "UTC", null, ReminderRecurrence.DAILY),
            System.currentTimeMillis(),
        )
        assertEquals(ReminderRecurrence.DAILY, daily.value?.recurrence)
        val unsupported = ReminderValidator.validate(
            ReminderInput("medicine-2", "Take prescribed medicine", future.toString(), "UTC", null, "weekly"),
            System.currentTimeMillis(),
        )
        assertNull(unsupported.value)
    }

    @Test
    fun validatorAcceptsFutureOffsetTimestampAndRejectsUnsafeInput() {
        val now = System.currentTimeMillis()
        val zone = ZoneId.of("UTC")
        val future = Instant.ofEpochMilli(now + 3_600_000).atOffset(ZoneOffset.UTC)
        val valid = ReminderValidator.validate(
            ReminderInput("task-1", "Call home", future.toString(), zone.id, null),
            now,
        )
        assertNotNull(valid.value)
        assertNull(valid.error)

        assertFalse(
            ReminderValidator.validate(
                ReminderInput("../task", "Call home", future.toString(), zone.id, null),
                now,
            ).value != null,
        )
        assertNotNull(
            ReminderValidator.validate(
                ReminderInput("task-2", "Call home", "2030-03-10T02:30:00-05:00", "America/New_York", null),
                now,
            ).error,
        )
        val overlap = ReminderValidator.validate(
            ReminderInput("task-3", "Call home", "2030-11-03T01:30:00-05:00", "America/New_York", null),
            now,
        )
        assertNotNull(overlap.value)
        assertEquals(Instant.parse("2030-11-03T06:30:00Z").toEpochMilli(), overlap.value?.triggerAtMillis)
        assertNotNull(
            ReminderValidator.validate(
                ReminderInput("task-5", "Call home", "2030-11-03T01:30:00-06:00", "America/New_York", null),
                now,
            ).error,
        )
    }

    @Test
    fun systemTimeChangesResolveTheSameLocalTimeInTheCurrentZone() {
        val local = LocalDate.now(ZoneOffset.UTC).plusDays(3).atTime(LocalTime.NOON)
        val result = ReminderTimePolicy.resolveAfterSystemTimeChange(
            local.toString(),
            ZoneId.of("Asia/Kolkata"),
            System.currentTimeMillis(),
        )

        assertNull(result.error)
        assertEquals(
            local.atZone(ZoneId.of("Asia/Kolkata")).toInstant().toEpochMilli(),
            result.triggerAtMillis,
        )
    }

    @Test
    fun systemTimeChangesRejectDaylightSavingGapsAndOverlaps() {
        val zone = ZoneId.of("America/New_York")
        val gap = ReminderTimePolicy.resolveAfterSystemTimeChange(
            LocalDateTime.of(2030, 3, 10, 2, 30).toString(),
            zone,
            0,
        )
        val overlap = ReminderTimePolicy.resolveAfterSystemTimeChange(
            LocalDateTime.of(2030, 11, 3, 1, 30).toString(),
            zone,
            0,
        )

        assertNull(gap.triggerAtMillis)
        assertTrue(gap.error?.contains("no longer exists") == true)
        assertNull(overlap.triggerAtMillis)
        assertTrue(overlap.error?.contains("ambiguous") == true)
    }

    @Test
    fun validatorRequiresAnExplicitTimezoneOffset() {
        val result = ReminderValidator.validate(
            ReminderInput("task-4", "Call home", "2030-01-02T10:00:00", "UTC", null),
            0,
        )

        assertNull(result.value)
        assertTrue(result.error?.contains("offset") == true)
    }
}
