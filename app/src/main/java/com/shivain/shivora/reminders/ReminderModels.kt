package com.shivain.shivora.reminders

data class ReminderRecord(
    val id: String,
    val title: String,
    val triggerAtMillis: Long,
    val localDateTime: String,
    val timeZone: String,
    val status: String,
    val precision: String,
    val snoozed: Boolean,
    val speechRequested: Boolean,
    val speechStatus: String,
    val createdAtMillis: Long,
    val updatedAtMillis: Long,
    val deliveredAtMillis: Long?,
    val error: String?,
    val recurrence: String = ReminderRecurrence.NONE,
)

data class ReminderInput(
    val id: String,
    val title: String,
    val timestamp: String,
    val timeZone: String,
    val speechRequested: Boolean?,
    val recurrence: String? = null,
)

data class ValidatedReminderInput(
    val id: String,
    val title: String,
    val triggerAtMillis: Long,
    val localDateTime: String,
    val timeZone: String,
    val speechRequested: Boolean?,
    val recurrence: String,
)

data class ReminderValidationResult(
    val value: ValidatedReminderInput?,
    val error: String?,
)

object ReminderStatus {
    const val SCHEDULED = "scheduled"
    const val DELIVERED = "delivered"
    const val MISSED = "missed"
    const val PERMISSION_BLOCKED = "permission-blocked"
    const val NEEDS_ATTENTION = "needs-attention"
    const val COMPLETED = "completed"
    const val CANCELLED = "cancelled"
}

object ReminderRecurrence {
    const val NONE = "none"
    const val DAILY = "daily"
}

object AlarmPrecision {
    const val EXACT = "exact"
    const val INEXACT = "inexact"
}

object SpeechStatus {
    const val NOT_REQUESTED = "not-requested"
    const val PENDING = "pending"
    const val SPOKEN = "spoken"
    const val FAILED = "failed"
    const val NOT_AVAILABLE = "notification-only"
}
