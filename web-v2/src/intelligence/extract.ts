import type { ExtractedTask } from './types.ts'

const planPreamble = /^(?:(?:please|i(?:'d| would)? like to|i want to|i need to|help me|can you|could you|would you)\s+)*(?:help me\s+)?(?:plan|organize|organise|schedule|arrange)\s+(?:(?:out)\s+)?(?:my day|today|tomorrow)\b(?:\s+(?:for\s+)?(?:today|tomorrow))?/i
const reminderPreamble = /^\s*(?:please\s+)?(?:remind me(?:\s+in\s+.+?)?\s+to|(?:set|create|add)\s+(?:up\s+)?(?:a\s+)?reminder to)\b/i
const listPreamble = /^(?:here(?:'s| is) what i need(?: to do)?|tasks?|things to do|i need to do)\s*[:,-]?\s*/i
const leadingFiller = /^(?:(?:and|then|also)\s+|i\s+(?:need|want|have)\s+to\s+|i\s+should\s+|please\s+)+/i
const timePattern = /\b(at|by|around)\s+(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)?\b/i
const taskSeparator = /[,;\n]+|[.!?](?=\s|$)|\b(?:and|then)\s+(?=(?:remind\s+me\s+to|i\s+(?:need|want|have|should)\s+to|call|email|send|buy|pick|book|pay|finish|complete|submit|write|read|meet|visit|clean|prepare|review|check|make|take|collect|drop|apply|order|plan|study|work|start|stop|renew|cancel|schedule|arrange|organize|organise)\b)/gi
const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const dailyRecurrence = /\b(?:every day|everyday|daily|roz|har din)\b/i

function localDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function nextDailyDate(timeText: string, now: Date): string | undefined {
  const match = timeText.match(/^(\d{2}):(\d{2})$/)
  if (!match) return undefined
  const occurrence = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(match[1]), Number(match[2]))
  if (occurrence.getTime() <= now.getTime()) occurrence.setDate(occurrence.getDate() + 1)
  return localDate(occurrence)
}

function validDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00`)
  return !Number.isNaN(parsed.getTime()) && localDate(parsed) === value
}

function extractDate(text: string, now: Date): { value?: string; text: string } {
  const iso = text.match(/\b(?:(?:on|by|for)\s+)?(\d{4}-\d{2}-\d{2})\b/i)
  if (iso?.[1] && validDate(iso[1])) {
    return { value: iso[1], text: text.replace(iso[0], ' ') }
  }

  const relative = text.match(/\b(?:(?:on|by|for)\s+)?(today|tomorrow)\b/i)
  if (relative?.[1]) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    if (relative[1].toLowerCase() === 'tomorrow') date.setDate(date.getDate() + 1)
    return { value: localDate(date), text: text.replace(relative[0], ' ') }
  }

  const weekday = text.match(/\b(?:(?:on|by|for)\s+)?(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i)
  if (weekday?.[2]) {
    const target = dayNames.indexOf(weekday[2].toLowerCase())
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    let daysAhead = (target - today.getDay() + 7) % 7
    if (weekday[1] || daysAhead === 0) daysAhead += 7
    today.setDate(today.getDate() + daysAhead)
    return { value: localDate(today), text: text.replace(weekday[0], ' ') }
  }

  return { text }
}

function extractTime(text: string): {
  value?: string
  qualifier?: ExtractedTask['timeQualifier']
  needsClarification?: boolean
  text: string
} {
  const match = text.match(timePattern)
  if (!match) {
    const period = text.match(/\b(morning|afternoon|evening)\b/i)
    if (!period) return { text }
    return {
      value: period[1]?.toLowerCase(),
      qualifier: 'around',
      text: text.replace(period[0], ' '),
    }
  }

  const [, qualifierText, hourText, minuteText, meridiemText] = match
  const hour = Number(hourText)
  const minute = Number(minuteText ?? '0')
  const meridiem = meridiemText?.replace(/\./g, '').toLowerCase()

  if (hour < 0 || hour > 23 || minute > 59) return { text }
  if (meridiem && (hour < 1 || hour > 12)) return { text }

  let normalizedHour = hour
  if (meridiem === 'pm' && hour < 12) normalizedHour += 12
  if (meridiem === 'am' && hour === 12) normalizedHour = 0

  const value = meridiem || minuteText
    ? `${String(normalizedHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    : String(hour)

  return {
    value,
    qualifier: qualifierText?.toLowerCase() as ExtractedTask['timeQualifier'],
    needsClarification: !meridiem && hour >= 1 && hour <= 12,
    text: text.replace(match[0], ' '),
  }
}

function cleanTitle(text: string): string {
  const cleaned = text
    .replace(/^[\s:.,!?-]+/, '')
    .replace(leadingFiller, '')
    .replace(/[\s:.,!?-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned ? `${cleaned[0]?.toUpperCase()}${cleaned.slice(1)}` : ''
}

function extractSharedDate(preamble: string, now: Date): string | undefined {
  return extractDate(preamble, now).value
}

export type RelativeReminderTime =
  | { triggerAtMillis: number }
  | { error: string }
  | null

export function extractRelativeReminderTime(input: string, now = new Date()): RelativeReminderTime {
  const relative = input.match(/^\s*(?:please\s+)?remind me\s+in\s+(.+?)\s+to\b/i)
  if (!relative?.[1]) return null

  const duration = relative[1].trim().match(/^([+-]?\d+)\s+(minutes?|hours?|days?)$/i)
  if (!duration) {
    return { error: 'Use a positive number of minutes, hours or days for a reminder.' }
  }

  const amount = Number(duration[1])
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { error: 'Choose a reminder time in the future using a positive number of minutes, hours or days.' }
  }

  const unit = duration[2]?.toLowerCase()
  const unitMillis = unit?.startsWith('minute') ? 60_000
    : unit?.startsWith('hour') ? 3_600_000
      : 86_400_000
  const triggerAtMillis = now.getTime() + amount * unitMillis
  const trigger = new Date(triggerAtMillis)
  if (
    !Number.isSafeInteger(triggerAtMillis)
    || triggerAtMillis <= now.getTime()
    || Number.isNaN(trigger.getTime())
    || trigger.getFullYear() < 2000
    || trigger.getFullYear() > 2100
  ) {
    return { error: 'That reminder time is outside the supported future date range.' }
  }

  return { triggerAtMillis }
}

export function extractTaskDetails(
  input: string,
  now = new Date(),
  relativeTriggerAtMillis?: number,
): ExtractedTask[] {
  const relativeTime = relativeTriggerAtMillis === undefined
    ? extractRelativeReminderTime(input, now)
    : { triggerAtMillis: relativeTriggerAtMillis }
  const triggerAtMillis = relativeTime && 'triggerAtMillis' in relativeTime
    ? relativeTime.triggerAtMillis
    : undefined
  const triggerDate = triggerAtMillis === undefined ? undefined : new Date(triggerAtMillis)
  const directive = input.match(planPreamble)?.[0] ?? ''
  const recurrence: ExtractedTask['recurrence'] = reminderPreamble.test(input) && dailyRecurrence.test(input) ? 'daily' : undefined
  const sharedDate = extractSharedDate(directive, now)
  const body = input
    .replace(planPreamble, '')
    .replace(reminderPreamble, '')
    .replace(listPreamble, '')
    .replace(dailyRecurrence, ' ')
    .replace(/^[\s:,-]+/, '')
    .trim()

  if (!body) return []

  const tasks: ExtractedTask[] = []
  for (const part of body.split(taskSeparator)) {
    const date = extractDate(part, now)
    const time = extractTime(date.text)
    const title = cleanTitle(time.text.replace(reminderPreamble, ' '))
    if (!title) continue

    tasks.push({
      title,
      dueDate: date.value ?? sharedDate ?? (triggerDate ? localDate(triggerDate) : recurrence && time.value ? nextDailyDate(time.value, now) : undefined),
      timeText: time.value ?? (triggerDate ? formatLocalTime(triggerDate) : undefined),
      timeQualifier: time.qualifier ?? (triggerDate ? 'at' : undefined),
      timeNeedsClarification: time.needsClarification ?? (triggerDate ? false : undefined),
      triggerAtMillis,
      recurrence,
    })
  }
  return tasks
}

function formatLocalTime(date: Date): string {
  const hour = date.getHours()
  const displayHour = hour % 12 || 12
  const meridiem = hour < 12 ? 'AM' : 'PM'
  return `${displayHour}:${String(date.getMinutes()).padStart(2, '0')} ${meridiem}`
}
