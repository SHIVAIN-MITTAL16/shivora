import type { TaskRecord } from '@/intelligence/types'

export interface NativeReminderRecord {
  id: string
  title: string
  recurrence?: 'daily'
  localDateTime: string
  status: 'scheduled' | 'delivered' | 'missed' | 'permission-blocked' | 'needs-attention' | 'completed' | 'cancelled'
  precision: 'exact' | 'inexact'
  snoozed: boolean
  speechRequested: boolean
  speechStatus: 'not-requested' | 'pending' | 'spoken' | 'failed' | 'notification-only'
  triggerAtMillis: number
  updatedAtMillis: number
  deliveredAtMillis: number | null
  error: string | null
}

export interface NativeReminderSnapshot {
  available: boolean
  reminders: NativeReminderRecord[]
  notificationPermission: boolean | null
  exactAlarmPermission: boolean | null
  error?: string
}

export interface NativeReminderResult {
  available: boolean
  ok: boolean
  reminder?: NativeReminderRecord | null
  notificationPermission?: boolean
  exactAlarmPermission?: boolean
  error?: string
}

interface NativeMessagePort {
  postMessage(message: string): void
  onmessage: ((event: { data: string }) => void) | null
}

declare global {
  interface Window {
    ShivoraBridge?: NativeMessagePort
  }
}

interface PendingMessage {
  resolve: (response: NativeReminderResult & { reminders?: NativeReminderRecord[] }) => void
  timeout: number
}

const pendingMessages = new Map<string, PendingMessage>()
const supportedReminderStates = new Set<NativeReminderRecord['status']>([
  'scheduled',
  'delivered',
  'missed',
  'permission-blocked',
  'needs-attention',
  'completed',
  'cancelled',
])
const supportedSpeechStates = new Set<NativeReminderRecord['speechStatus']>([
  'not-requested',
  'pending',
  'spoken',
  'failed',
  'notification-only',
])

export function isNativeReminderBridgeAvailable(): boolean {
  return getPort() !== undefined
}

export function createReminderScheduleInput(
  task: Pick<TaskRecord, 'id' | 'title' | 'dueDate' | 'timeText' | 'timeQualifier' | 'timeNeedsClarification' | 'triggerAtMillis' | 'recurrence'>,
  nowMillis = Date.now(),
): { input: Record<string, string | boolean> | null; reason: string | null } {
  if (task.triggerAtMillis !== undefined) {
    if (!Number.isSafeInteger(task.triggerAtMillis) || task.triggerAtMillis <= nowMillis) {
      return { input: null, reason: 'This reminder time has passed. Choose a new future time and approve again.' }
    }
    if (!task.title.trim() || task.title.trim().length > 160) {
      return { input: null, reason: 'The reminder title is not valid.' }
    }

    const triggerDate = new Date(task.triggerAtMillis)
    if (Number.isNaN(triggerDate.getTime()) || triggerDate.getFullYear() < 2000 || triggerDate.getFullYear() > 2100) {
      return { input: null, reason: 'This reminder time is outside the supported date range.' }
    }
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!timeZone) return { input: null, reason: 'The device timezone is unavailable.' }

    return {
      input: {
        id: task.id,
        title: task.title.trim(),
        timestamp: `${formatLocalTimestamp(triggerDate)}${formatOffset(triggerDate)}`,
        timeZone,
        ...(task.recurrence === 'daily' ? { recurrence: 'daily' } : {}),
      },
      reason: null,
    }
  }

  if (!task.dueDate || !task.timeText) {
    return { input: null, reason: 'Add an exact date and time to schedule an alert.' }
  }
  if (task.timeQualifier && task.timeQualifier !== 'at') {
    return { input: null, reason: 'Only an exact time can be scheduled as an alert.' }
  }
  if (task.timeNeedsClarification !== false) {
    return { input: null, reason: 'Confirm AM or PM before scheduling this alert.' }
  }

  const date = task.dueDate.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const time = parseExplicitTime(task.timeText)
  if (!date || !time || !task.title.trim() || task.title.trim().length > 160) {
    return { input: null, reason: 'The date, time or title is not valid for an alert.' }
  }

  const year = Number(date[1])
  const month = Number(date[2])
  const day = Number(date[3])
  const [hour, minute] = time
  const localDate = new Date(year, month - 1, day, hour, minute, 0, 0)
  if (
    localDate.getFullYear() !== year
    || localDate.getMonth() !== month - 1
    || localDate.getDate() !== day
    || localDate.getHours() !== hour
    || localDate.getMinutes() !== minute
  ) {
    return { input: null, reason: 'This local date or time does not exist on the device.' }
  }
  if (localDate.getTime() <= nowMillis) {
    return { input: null, reason: 'Choose a future time for this alert.' }
  }

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (!timeZone) return { input: null, reason: 'The device timezone is unavailable.' }

  return {
    input: {
      id: task.id,
      title: task.title.trim(),
      timestamp: `${task.dueDate}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00${formatOffset(localDate)}`,
      timeZone,
      ...(task.recurrence === 'daily' ? { recurrence: 'daily' } : {}),
    },
    reason: null,
  }
}

export async function listNativeReminders(): Promise<NativeReminderSnapshot> {
  if (!getPort()) {
    return {
      available: false,
      reminders: [],
      notificationPermission: null,
      exactAlarmPermission: null,
    }
  }

  const result = await requestNative({ operation: 'list' })
  return {
    available: true,
    reminders: result.reminders ?? [],
    notificationPermission: result.notificationPermission ?? false,
    exactAlarmPermission: result.exactAlarmPermission ?? false,
    error: result.ok ? undefined : result.error,
  }
}

export function scheduleNativeReminder(
  task: Parameters<typeof createReminderScheduleInput>[0],
): Promise<NativeReminderResult> {
  const schedule = createReminderScheduleInput(task)
  if (!schedule.input) {
    return Promise.resolve({ available: true, ok: false, error: schedule.reason ?? 'This alert cannot be scheduled.' })
  }
  return requestNative({ operation: 'schedule', ...schedule.input })
}

export function updateNativeReminder(
  task: Parameters<typeof createReminderScheduleInput>[0],
): Promise<NativeReminderResult> {
  const schedule = createReminderScheduleInput(task)
  if (!schedule.input) {
    return Promise.resolve({ available: true, ok: false, error: schedule.reason ?? 'This alert cannot be scheduled.' })
  }
  return requestNative({ operation: 'update', ...schedule.input })
}

export function cancelNativeReminder(id: string): Promise<NativeReminderResult> {
  return requestNative({ operation: 'cancel', id })
}

export function completeNativeReminder(id: string): Promise<NativeReminderResult> {
  return requestNative({ operation: 'complete', id })
}

export function deleteNativeReminder(id: string): Promise<NativeReminderResult> {
  return requestNative({ operation: 'delete', id })
}

export function snoozeNativeReminder(id: string, minutes = 10): Promise<NativeReminderResult> {
  return requestNative({ operation: 'snooze', id, minutes })
}

export function setNativeReminderSpeech(id: string, enabled: boolean): Promise<NativeReminderResult> {
  return requestNative({ operation: 'set_speech', id, enabled })
}

export function requestNativeNotificationPermission(): Promise<NativeReminderResult> {
  return requestNative({ operation: 'request_notifications' })
}

export function openNativeNotificationSettings(): Promise<NativeReminderResult> {
  return requestNative({ operation: 'open_notification_settings' })
}

export function openNativeExactAlarmSettings(): Promise<NativeReminderResult> {
  return requestNative({ operation: 'open_exact_alarm_settings' })
}

function requestNative(
  message: Record<string, string | boolean | number>,
): Promise<NativeReminderResult & { reminders?: NativeReminderRecord[] }> {
  const port = getPort()
  if (!port) return Promise.resolve({ available: false, ok: false, error: 'Native reminders are available in the Android app.' })

  const requestId = createRequestId()
  installResponseHandler(port)
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => {
      pendingMessages.delete(requestId)
      resolve({ available: true, ok: false, error: 'Android did not respond. Check the reminder status before retrying.' })
    }, 15_000)
    pendingMessages.set(requestId, { resolve, timeout })
    try {
      port.postMessage(JSON.stringify({ ...message, requestId }))
    } catch {
      window.clearTimeout(timeout)
      pendingMessages.delete(requestId)
      resolve({ available: true, ok: false, error: 'The Android reminder connection could not be reached.' })
    }
  })
}

function installResponseHandler(port: NativeMessagePort) {
  if (port.onmessage === handleNativeResponse) return
  port.onmessage = handleNativeResponse
}

function handleNativeResponse(event: { data: string }) {
  let response: unknown
  try {
    response = JSON.parse(event.data)
  } catch {
    return
  }
  if (!isRecord(response) || typeof response.requestId !== 'string') return

  const pending = pendingMessages.get(response.requestId)
  if (!pending) return
  window.clearTimeout(pending.timeout)
  pendingMessages.delete(response.requestId)
  pending.resolve({
    available: true,
    ok: response.ok === true,
    ...(isNativeReminder(response.reminder) ? { reminder: response.reminder } : {}),
    ...(Array.isArray(response.reminders)
      ? { reminders: response.reminders.filter(isNativeReminder) }
      : {}),
    ...(typeof response.notificationPermission === 'boolean'
      ? { notificationPermission: response.notificationPermission }
      : {}),
    ...(typeof response.exactAlarmPermission === 'boolean'
      ? { exactAlarmPermission: response.exactAlarmPermission }
      : {}),
    ...(typeof response.error === 'string' ? { error: response.error } : {}),
  })
}

function isNativeReminder(value: unknown): value is NativeReminderRecord {
  if (!isRecord(value)) return false
  return typeof value.id === 'string'
    && typeof value.title === 'string'
    && (value.recurrence === undefined || value.recurrence === 'daily')
    && typeof value.localDateTime === 'string'
    && supportedReminderStates.has(value.status as NativeReminderRecord['status'])
    && (value.precision === 'exact' || value.precision === 'inexact')
    && typeof value.snoozed === 'boolean'
    && typeof value.speechRequested === 'boolean'
    && supportedSpeechStates.has(value.speechStatus as NativeReminderRecord['speechStatus'])
    && typeof value.triggerAtMillis === 'number'
    && typeof value.updatedAtMillis === 'number'
    && (typeof value.deliveredAtMillis === 'number' || value.deliveredAtMillis === null)
    && (typeof value.error === 'string' || value.error === null)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getPort(): NativeMessagePort | undefined {
  return typeof window === 'undefined' ? undefined : window.ShivoraBridge
}

function createRequestId(): string {
  return `web_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`
}

function parseExplicitTime(value: string): [number, number] | null {
  const match = value.trim().match(/^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i)
  if (!match) return null

  const hour = Number(match[1])
  const minute = Number(match[2] ?? '0')
  const meridiem = match[3]?.toLowerCase()
  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    return [meridiem === 'pm' ? (hour % 12) + 12 : hour % 12, minute]
  }
  if (hour > 23 || (hour >= 1 && hour <= 12)) return null
  return [hour, minute]
}

function formatOffset(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const absoluteMinutes = Math.abs(offsetMinutes)
  const hours = String(Math.floor(absoluteMinutes / 60)).padStart(2, '0')
  const minutes = String(absoluteMinutes % 60).padStart(2, '0')
  return `${sign}${hours}:${minutes}`
}

function formatLocalTimestamp(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  const second = String(date.getSeconds()).padStart(2, '0')
  const millisecond = date.getMilliseconds()
  const fraction = millisecond ? `.${String(millisecond).padStart(3, '0')}` : ''
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${fraction}`
}
