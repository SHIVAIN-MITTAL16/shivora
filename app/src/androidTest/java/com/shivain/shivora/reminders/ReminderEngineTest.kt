package com.shivain.shivora.reminders

import android.Manifest
import android.os.Build
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ReminderEngineTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private lateinit var store: InMemoryReminderStore
    private lateinit var scheduler: FakeReminderScheduler
    private lateinit var engine: ReminderEngine

    @Before
    fun setUp() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            instrumentation.uiAutomation.grantRuntimePermission(
                context.packageName,
                Manifest.permission.POST_NOTIFICATIONS,
            )
        }
        store = InMemoryReminderStore()
        scheduler = FakeReminderScheduler()
        engine = ReminderEngine(context, store, scheduler)
        engine.ensureNotificationChannels()
        assertTrue(engine.notificationsAllowed())
    }

    @After
    fun tearDown() {
        store.records.clear()
        scheduler.alarms.clear()
    }

    @Test
    fun repeatedSchedulingKeepsOneAlarmAndTransitionsThroughSnoozeAndComplete() {
        val now = System.currentTimeMillis()
        val input = futureInput("task-test")
        val first = engine.schedule(input, updateOnly = false, nowMillis = now)
        val second = engine.schedule(input, updateOnly = false, nowMillis = now)

        assertTrue(first.ok)
        assertTrue(second.ok)
        assertEquals(1, store.all().size)
        assertEquals(1, scheduler.alarms.size)
        val updated = engine.schedule(input.copy(title = "Updated test reminder"), updateOnly = true, nowMillis = now)
        assertTrue(updated.ok)
        assertEquals(1, store.all().size)
        assertEquals("Updated test reminder", store.get("task-test")?.title)

        val delivered = engine.deliver("task-test", first.record!!.triggerAtMillis)
        assertFalse(delivered.shouldSpeak)
        assertEquals(ReminderStatus.DELIVERED, store.get("task-test")?.status)

        val snoozedAt = first.record.triggerAtMillis + 1_000
        val snoozed = engine.snooze("task-test", 10, snoozedAt)
        assertTrue(snoozed.ok)
        assertTrue(snoozed.record!!.snoozed)
        assertEquals(ReminderStatus.SCHEDULED, snoozed.record.status)
        assertEquals(snoozedAt + 10 * 60_000L, snoozed.record.triggerAtMillis)

        val completed = engine.complete("task-test")
        assertTrue(completed.ok)
        assertEquals(ReminderStatus.COMPLETED, completed.record?.status)
        assertFalse(scheduler.alarms.containsKey("task-test"))
    }

    @Test
    fun dailyReminderRearmsAtSameLocalTimeAndCanBeCancelled() {
        val zone = ZoneId.systemDefault()
        val start = LocalDateTime.now(zone).plusDays(1).withSecond(0).withNano(0)
        val first = start.atZone(zone).toInstant().toEpochMilli()
        val input = ReminderInput(
            "medicine-daily",
            "Take prescribed medicine",
            start.atZone(zone).toOffsetDateTime().toString(),
            zone.id,
            null,
            ReminderRecurrence.DAILY,
        )
        val scheduled = engine.schedule(input, updateOnly = false, nowMillis = System.currentTimeMillis())
        assertTrue(scheduled.ok)
        assertEquals(ReminderRecurrence.DAILY, scheduled.record?.recurrence)
        val delivered = engine.deliver("medicine-daily", first)
        assertFalse(delivered.shouldSpeak)
        val next = store.get("medicine-daily")!!
        assertEquals(ReminderStatus.SCHEDULED, next.status)
        assertEquals(start.plusDays(1), LocalDateTime.parse(next.localDateTime))
        assertTrue(next.triggerAtMillis > first)
        assertTrue(engine.cancel("medicine-daily").ok)
        assertFalse(scheduler.alarms.containsKey("medicine-daily"))
    }

    @Test
    fun databasePersistsRecordsAndUpsertsByReminderId() {
        val testContext = instrumentation.context
        testContext.deleteDatabase("shivora_reminders.db")
        val firstDatabase = ReminderDatabase(testContext)
        var reopenedDatabase: ReminderDatabase? = null
        val record = ReminderRecord(
            id = "persistent-test",
            title = "Persistence check",
            triggerAtMillis = System.currentTimeMillis() + 60_000,
            localDateTime = "2030-01-01T10:00",
            timeZone = "UTC",
            status = ReminderStatus.SCHEDULED,
            precision = AlarmPrecision.INEXACT,
            snoozed = false,
            speechRequested = false,
            speechStatus = SpeechStatus.NOT_REQUESTED,
            createdAtMillis = 1,
            updatedAtMillis = 1,
            deliveredAtMillis = null,
            error = null,
        )
        try {
            firstDatabase.upsert(record)
            firstDatabase.upsert(record.copy(title = "Updated persistence check"))
            firstDatabase.close()

            reopenedDatabase = ReminderDatabase(testContext)
            val restored = reopenedDatabase.get(record.id)
            assertEquals("Updated persistence check", restored?.title)
            assertEquals(1, reopenedDatabase.all().count { it.id == record.id })
        } finally {
            firstDatabase.close()
            reopenedDatabase?.close()
            testContext.deleteDatabase("shivora_reminders.db")
        }
    }

    @Test
    fun deletionRemovesTheStoredReminderAndItsAlarm() {
        val now = System.currentTimeMillis()
        val scheduled = engine.schedule(futureInput("task-delete"), false, now)
        assertTrue(scheduled.ok)

        val deleted = engine.delete("task-delete")

        assertTrue(deleted.ok)
        assertNull(store.get("task-delete"))
        assertFalse(scheduler.alarms.containsKey("task-delete"))
    }

    @Test
    fun notificationPermissionBlockIsPersistedWithoutSchedulingAnAlarm() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        instrumentation.uiAutomation.revokeRuntimePermission(
            context.packageName,
            Manifest.permission.POST_NOTIFICATIONS,
        )
        try {
            val now = System.currentTimeMillis()
            val result = engine.schedule(futureInput("task-permission"), false, now)

            assertTrue(result.ok)
            assertEquals(ReminderStatus.PERMISSION_BLOCKED, result.record?.status)
            assertTrue(scheduler.alarms.isEmpty())
        } finally {
            instrumentation.uiAutomation.grantRuntimePermission(
                context.packageName,
                Manifest.permission.POST_NOTIFICATIONS,
            )
        }
    }

    @Test
    fun inexactFallbackIsPersistedAsPotentiallyDelayed() {
        scheduler.precision = AlarmPrecision.INEXACT
        val now = System.currentTimeMillis()

        val result = engine.schedule(futureInput("task-inexact"), false, now)

        assertTrue(result.ok)
        assertEquals(AlarmPrecision.INEXACT, result.record?.precision)
    }

    @Test
    fun timeChangeMarksPastScheduledRemindersAsMissed() {
        val zone = ZoneId.systemDefault()
        val local = LocalDateTime.of(LocalDate.now(zone).plusDays(3), LocalTime.NOON)
        val triggerAt = local.atZone(zone).toInstant().toEpochMilli()
        store.upsert(
            ReminderRecord(
                id = "task-time-change",
                title = "Time change",
                triggerAtMillis = triggerAt,
                localDateTime = local.toString(),
                timeZone = zone.id,
                status = ReminderStatus.SCHEDULED,
                precision = AlarmPrecision.EXACT,
                snoozed = false,
                speechRequested = false,
                speechStatus = SpeechStatus.NOT_REQUESTED,
                createdAtMillis = 1,
                updatedAtMillis = 1,
                deliveredAtMillis = null,
                error = null,
            ),
        )

        engine.rescheduleAfterSystemChange(triggerAt + 1)

        assertEquals(ReminderStatus.MISSED, store.get("task-time-change")?.status)
        assertFalse(scheduler.alarms.containsKey("task-time-change"))
    }

    private fun futureInput(id: String): ReminderInput {
        val zone = ZoneId.systemDefault()
        val local = LocalDateTime.of(LocalDate.now(zone).plusDays(3), LocalTime.NOON)
        val zoned = local.atZone(zone)
        return ReminderInput(
            id = id,
            title = "Test reminder",
            timestamp = zoned.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
            timeZone = zone.id,
            speechRequested = false,
        )
    }
}

private class InMemoryReminderStore : ReminderStore {
    val records = linkedMapOf<String, ReminderRecord>()

    override fun get(id: String): ReminderRecord? = records[id]
    override fun all(): List<ReminderRecord> = records.values.sortedBy { it.triggerAtMillis }
    override fun upsert(reminder: ReminderRecord) {
        records[reminder.id] = reminder
    }
    override fun delete(id: String) {
        records.remove(id)
    }
}

private class FakeReminderScheduler : ReminderAlarmScheduler {
    val alarms = linkedMapOf<String, Long>()
    var precision = AlarmPrecision.EXACT

    override fun schedule(id: String, triggerAtMillis: Long): String {
        alarms[id] = triggerAtMillis
        return precision
    }

    override fun cancel(id: String) {
        alarms.remove(id)
    }

    override fun canScheduleExactAlarms(): Boolean = precision == AlarmPrecision.EXACT
}
