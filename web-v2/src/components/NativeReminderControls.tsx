import type { TaskRecord } from '@/intelligence/types'
import {
  createReminderScheduleInput,
  type NativeReminderRecord,
  type NativeReminderSnapshot,
} from '@/lib/native-reminders'

interface NativeReminderControlsProps {
  task: TaskRecord
  snapshot: NativeReminderSnapshot
  operationError?: string
  onSchedule: (task: TaskRecord) => void
  onCancel: (taskId: string) => void
  onSnooze: (taskId: string) => void
  onSetSpeech: (taskId: string, enabled: boolean) => void
  onRequestNotifications: () => void
  onOpenNotificationSettings: () => void
  onOpenExactAlarmSettings: () => void
}

export function NativeReminderControls({
  task,
  snapshot,
  operationError,
  onSchedule,
  onCancel,
  onSnooze,
  onSetSpeech,
  onRequestNotifications,
  onOpenNotificationSettings,
  onOpenExactAlarmSettings,
}: NativeReminderControlsProps) {
  const reminder = snapshot.reminders.find((item) => item.id === task.id)
  if (!task.dueDate && !task.timeText && task.triggerAtMillis === undefined && !reminder) return null
  if (task.status === 'completed' && !reminder) return null

  const schedule = createReminderScheduleInput(task)
  const message = getStatusMessage(snapshot, reminder, schedule.reason)

  return (
    <div className="native-reminder-controls" role="group" aria-label="Reminder delivery">
      <p className="task-reminder-status" role="status" aria-live="polite">
        {message}
      </p>
      {operationError && <p className="task-reminder-error" role="alert">{operationError}</p>}

      {snapshot.available && task.status === 'pending' && (
        <div className="native-reminder-actions">
          {(!reminder || ['cancelled', 'missed', 'needs-attention'].includes(reminder.status))
            && schedule.input
            && <button className="task-button" type="button" onClick={() => onSchedule(task)}>
              {reminder ? 'Try alert again' : 'Schedule alert'}
            </button>}
          {reminder?.status === 'scheduled' && (
            <button className="task-button" type="button" onClick={() => onCancel(task.id)}>
              Cancel alert
            </button>
          )}
          {reminder?.status === 'delivered' && (
            <button className="task-button" type="button" onClick={() => onSnooze(task.id)}>
              Snooze 10 min
            </button>
          )}
          {reminder?.status === 'permission-blocked' && (
            <>
              <button className="task-button" type="button" onClick={onRequestNotifications}>
                Allow notifications
              </button>
              <button className="task-button" type="button" onClick={onOpenNotificationSettings}>
                Notification settings
              </button>
            </>
          )}
          {reminder?.status === 'scheduled' && reminder.precision === 'inexact' && snapshot.exactAlarmPermission === false && (
            <button className="task-button" type="button" onClick={onOpenExactAlarmSettings}>
              Enable precise alerts
            </button>
          )}
          {reminder?.status === 'scheduled' && (
            <label className="reminder-speech-toggle">
              <input
                type="checkbox"
                checked={reminder.speechRequested}
                onChange={(event) => onSetSpeech(task.id, event.target.checked)}
              />
              Read aloud
            </label>
          )}
        </div>
      )}
    </div>
  )
}

function getStatusMessage(
  snapshot: NativeReminderSnapshot,
  reminder: NativeReminderRecord | undefined,
  scheduleReason: string | null,
): string {
  if (!snapshot.available) return 'Task saved · alerts are unavailable in this browser.'
  if (!reminder) return scheduleReason
    ? `Not scheduled · ${scheduleReason}`
    : 'Not scheduled yet.'

  const delivery = reminder.status === 'scheduled'
    ? `${reminder.snoozed ? 'Snoozed · ' : ''}Scheduled${reminder.precision === 'inexact' ? ' · may be delayed' : ''}.`
    : reminder.status === 'delivered'
      ? 'Delivered to Android notifications.'
      : reminder.status === 'missed'
        ? 'Missed.'
        : reminder.status === 'permission-blocked'
          ? 'Blocked · notifications are off.'
          : reminder.status === 'needs-attention'
            ? reminder.error ?? 'Needs attention.'
            : reminder.status === 'completed'
              ? 'Completed.'
              : 'Alert cancelled.'

  if (
    !reminder.speechRequested
    || (reminder.status !== 'scheduled' && reminder.status !== 'delivered')
  ) return delivery
  const speech = reminder.speechStatus === 'spoken'
    ? 'Spoken · confirmed.'
    : reminder.speechStatus === 'failed'
      ? 'Speech was not confirmed.'
      : reminder.speechStatus === 'notification-only'
        ? 'Notification only · speech was unavailable.'
        : 'Read-aloud enabled.'
  return `${delivery} ${speech}`
}
