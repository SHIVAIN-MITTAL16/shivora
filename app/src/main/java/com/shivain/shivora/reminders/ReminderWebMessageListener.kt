package com.shivain.shivora.reminders

import android.net.Uri
import android.util.Log
import android.webkit.WebView
import androidx.lifecycle.lifecycleScope
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import com.shivain.shivora.MainActivity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

class ReminderWebMessageListener(
    private val activity: MainActivity,
    private val engine: ReminderEngine,
) : WebViewCompat.WebMessageListener {
    override fun onPostMessage(
        view: WebView,
        message: WebMessageCompat,
        sourceOrigin: Uri,
        isMainFrame: Boolean,
        replyProxy: JavaScriptReplyProxy,
    ) {
        if (!isMainFrame || !isTrustedOrigin(sourceOrigin)) return

        val raw = message.data
        if (raw.isNullOrBlank() || raw.length > MAX_MESSAGE_LENGTH) {
            reply(replyProxy, errorResponse("", "The reminder request is empty or too large."))
            return
        }

        val request = try {
            JSONObject(raw)
        } catch (_: JSONException) {
            reply(replyProxy, errorResponse("", "The reminder request could not be read."))
            return
        }
        val requestId = request.optString("requestId")
        if (!requestIdPattern.matches(requestId)) {
            reply(replyProxy, errorResponse("", "The reminder request identifier is invalid."))
            return
        }

        when (request.optString("operation")) {
            "request_notifications" -> requestNotifications(requestId, replyProxy)
            "open_notification_settings" -> {
                val opened = activity.openNotificationSettings()
                reply(
                    replyProxy,
                    JSONObject()
                        .put("requestId", requestId)
                        .put("ok", opened)
                        .put("error", if (opened) JSONObject.NULL else "Notification settings are unavailable."),
                )
            }
            "open_exact_alarm_settings" -> {
                val opened = activity.openExactAlarmSettings()
                reply(
                    replyProxy,
                    JSONObject()
                        .put("requestId", requestId)
                        .put("ok", opened)
                        .put("exactAlarmPermission", engine.exactAlarmsAllowed())
                        .put("error", if (opened) JSONObject.NULL else "Exact-alarm settings are unavailable."),
                )
            }
            else -> runOperation(requestId, request, replyProxy)
        }
    }

    private fun requestNotifications(requestId: String, replyProxy: JavaScriptReplyProxy) {
        activity.requestNotificationPermission { granted ->
            activity.lifecycleScope.launch {
                if (granted) {
                    withContext(Dispatchers.IO) {
                        engine.rescheduleAfterSystemChange()
                    }
                }
                val response = JSONObject()
                    .put("requestId", requestId)
                    .put("ok", true)
                    .put("notificationPermission", granted && engine.notificationsAllowed())
                    .put("exactAlarmPermission", engine.exactAlarmsAllowed())
                reply(replyProxy, response)
            }
        }
    }

    private fun runOperation(
        requestId: String,
        request: JSONObject,
        replyProxy: JavaScriptReplyProxy,
    ) {
        activity.lifecycleScope.launch {
            try {
                val response = withContext(Dispatchers.IO) {
                    execute(requestId, request)
                }
                reply(replyProxy, response)
            } catch (error: android.database.sqlite.SQLiteException) {
                Log.e(TAG, "Reminder storage operation failed.", error)
                reply(replyProxy, errorResponse(requestId, "Reminder storage is unavailable. No change was confirmed."))
            } catch (error: SecurityException) {
                Log.e(TAG, "Android rejected a reminder operation.", error)
                reply(replyProxy, errorResponse(requestId, "Android did not allow that reminder operation."))
            }
        }
    }

    private fun execute(requestId: String, request: JSONObject): JSONObject {
        val operation = request.optString("operation")
        val result = when (operation) {
            "list" -> return listResponse(requestId)
            "schedule", "update" -> {
                val input = scheduleInput(request) ?: return errorResponse(
                    requestId,
                    "Reminder title, timestamp, timezone, or speech option is invalid.",
                )
                engine.schedule(input, updateOnly = operation == "update")
            }
            "cancel" -> engine.cancel(requiredString(request, "id") ?: return invalidField(requestId, "identifier"))
            "complete" -> engine.complete(requiredString(request, "id") ?: return invalidField(requestId, "identifier"))
            "delete" -> engine.delete(requiredString(request, "id") ?: return invalidField(requestId, "identifier"))
            "snooze" -> {
                val id = requiredString(request, "id") ?: return invalidField(requestId, "identifier")
                val minutes = request.opt("minutes") as? Int ?: return invalidField(requestId, "snooze duration")
                engine.snooze(id, minutes)
            }
            "set_speech" -> {
                val id = requiredString(request, "id") ?: return invalidField(requestId, "identifier")
                val enabled = request.opt("enabled") as? Boolean ?: return invalidField(requestId, "speech option")
                engine.setSpeechRequested(id, enabled)
            }
            else -> return errorResponse(requestId, "That reminder operation is not supported.")
        }
        return operationResponse(requestId, result)
    }

    private fun scheduleInput(request: JSONObject): ReminderInput? {
        val id = requiredString(request, "id") ?: return null
        val title = requiredString(request, "title") ?: return null
        val timestamp = requiredString(request, "timestamp") ?: return null
        val timeZone = requiredString(request, "timeZone") ?: return null
        val speech = if (request.has("speechRequested")) {
            request.opt("speechRequested") as? Boolean ?: return null
        } else {
            null
        }
        val recurrence = if (request.has("recurrence")) request.opt("recurrence") as? String ?: return null else null
        return ReminderInput(id, title, timestamp, timeZone, speech, recurrence)
    }

    private fun listResponse(requestId: String): JSONObject {
        val reminders = JSONArray()
        engine.list().forEach { reminders.put(it.toJson()) }
        return JSONObject()
            .put("requestId", requestId)
            .put("ok", true)
            .put("operation", "list")
            .put("reminders", reminders)
            .put("notificationPermission", engine.notificationsAllowed())
            .put("exactAlarmPermission", engine.exactAlarmsAllowed())
    }

    private fun operationResponse(requestId: String, result: ReminderOperationResult) =
        JSONObject()
            .put("requestId", requestId)
            .put("ok", result.ok)
            .put("error", result.error ?: JSONObject.NULL)
            .put("reminder", result.record?.toJson() ?: JSONObject.NULL)
            .put("notificationPermission", engine.notificationsAllowed())
            .put("exactAlarmPermission", engine.exactAlarmsAllowed())

    private fun ReminderRecord.toJson() = JSONObject()
        .put("id", id)
        .put("title", title)
        .put("recurrence", recurrence)
        .put("status", status)
        .put("precision", precision)
        .put("snoozed", snoozed)
        .put("speechRequested", speechRequested)
        .put("speechStatus", speechStatus)
        .put("triggerAtMillis", triggerAtMillis)
        .put("localDateTime", localDateTime)
        .put("updatedAtMillis", updatedAtMillis)
        .put("deliveredAtMillis", deliveredAtMillis ?: JSONObject.NULL)
        .put("error", error ?: JSONObject.NULL)

    private fun invalidField(requestId: String, field: String) =
        errorResponse(requestId, "The reminder $field is invalid.")

    private fun requiredString(request: JSONObject, field: String): String? =
        request.opt(field) as? String

    private fun reply(replyProxy: JavaScriptReplyProxy, response: JSONObject) {
        replyProxy.postMessage(response.toString())
    }

    private fun errorResponse(requestId: String, message: String) =
        JSONObject().put("requestId", requestId).put("ok", false).put("error", message)

    private fun isTrustedOrigin(origin: Uri): Boolean =
        origin.scheme == TRUSTED_SCHEME
            && origin.host == TRUSTED_HOST
            && (origin.port == -1 || origin.port == 443)

    private companion object {
        const val TRUSTED_SCHEME = "https"
        const val TRUSTED_HOST = "appassets.androidplatform.net"
        const val MAX_MESSAGE_LENGTH = 8_192
        const val TAG = "ShivoraBridge"
        val requestIdPattern = Regex("^[A-Za-z0-9._:-]{1,80}$")
    }
}
