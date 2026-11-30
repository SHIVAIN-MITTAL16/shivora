package com.shivain.shivora.reminders

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

interface ReminderStore {
    fun get(id: String): ReminderRecord?
    fun all(): List<ReminderRecord>
    fun upsert(reminder: ReminderRecord)
    fun delete(id: String)
}

class ReminderDatabase(context: Context) : SQLiteOpenHelper(
    context.applicationContext,
    DATABASE_NAME,
    null,
    DATABASE_VERSION,
), ReminderStore {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE $TABLE_NAME (
                id TEXT NOT NULL PRIMARY KEY,
                title TEXT NOT NULL,
                trigger_at INTEGER NOT NULL,
                local_date_time TEXT NOT NULL,
                time_zone TEXT NOT NULL,
                status TEXT NOT NULL,
                precision TEXT NOT NULL,
                snoozed INTEGER NOT NULL,
                speech_requested INTEGER NOT NULL,
                speech_status TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                delivered_at INTEGER,
                error TEXT
                ,recurrence TEXT NOT NULL DEFAULT 'none'
            )
            """.trimIndent(),
        )
        db.execSQL("CREATE INDEX reminders_status_due ON $TABLE_NAME(status, trigger_at)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        if (oldVersion < 1) {
            onCreate(db)
            return
        }
        if (oldVersion < 2) db.execSQL("ALTER TABLE $TABLE_NAME ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none'")
    }

    override fun get(id: String): ReminderRecord? =
        readableDatabase.query(
            TABLE_NAME,
            null,
            "id = ?",
            arrayOf(id),
            null,
            null,
            null,
            "1",
        ).use { cursor ->
            if (cursor.moveToFirst()) cursor.toReminderRecord() else null
        }

    override fun all(): List<ReminderRecord> =
        readableDatabase.query(
            TABLE_NAME,
            null,
            null,
            null,
            null,
            null,
            "trigger_at ASC",
        ).use { cursor ->
            buildList {
                while (cursor.moveToNext()) add(cursor.toReminderRecord())
            }
        }

    override fun upsert(reminder: ReminderRecord) {
        writableDatabase.insertWithOnConflict(
            TABLE_NAME,
            null,
            reminder.toContentValues(),
            SQLiteDatabase.CONFLICT_REPLACE,
        )
    }

    override fun delete(id: String) {
        writableDatabase.delete(TABLE_NAME, "id = ?", arrayOf(id))
    }

    private fun ReminderRecord.toContentValues() = ContentValues().apply {
        put("id", id)
        put("title", title)
        put("trigger_at", triggerAtMillis)
        put("local_date_time", localDateTime)
        put("time_zone", timeZone)
        put("status", status)
        put("precision", precision)
        put("snoozed", if (snoozed) 1 else 0)
        put("speech_requested", if (speechRequested) 1 else 0)
        put("speech_status", speechStatus)
        put("created_at", createdAtMillis)
        put("updated_at", updatedAtMillis)
        put("delivered_at", deliveredAtMillis)
        put("error", error)
        put("recurrence", recurrence)
    }

    private fun Cursor.toReminderRecord() = ReminderRecord(
        id = getString(getColumnIndexOrThrow("id")),
        title = getString(getColumnIndexOrThrow("title")),
        triggerAtMillis = getLong(getColumnIndexOrThrow("trigger_at")),
        localDateTime = getString(getColumnIndexOrThrow("local_date_time")),
        timeZone = getString(getColumnIndexOrThrow("time_zone")),
        status = getString(getColumnIndexOrThrow("status")),
        precision = getString(getColumnIndexOrThrow("precision")),
        snoozed = getInt(getColumnIndexOrThrow("snoozed")) == 1,
        speechRequested = getInt(getColumnIndexOrThrow("speech_requested")) == 1,
        speechStatus = getString(getColumnIndexOrThrow("speech_status")),
        createdAtMillis = getLong(getColumnIndexOrThrow("created_at")),
        updatedAtMillis = getLong(getColumnIndexOrThrow("updated_at")),
        deliveredAtMillis = getColumnIndex("delivered_at")
            .takeIf { it >= 0 && !isNull(it) }
            ?.let(::getLong),
        error = getColumnIndex("error")
            .takeIf { it >= 0 && !isNull(it) }
            ?.let(::getString),
        recurrence = getColumnIndex("recurrence")
            .takeIf { it >= 0 }
            ?.let(::getString) ?: ReminderRecurrence.NONE,
    )

    companion object {
        private const val DATABASE_NAME = "shivora_reminders.db"
        private const val DATABASE_VERSION = 2
        private const val TABLE_NAME = "reminders"
    }
}
