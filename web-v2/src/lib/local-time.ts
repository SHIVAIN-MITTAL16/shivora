export type GreetingPeriod = 'morning' | 'afternoon' | 'evening' | 'late-night'

export interface GreetingCopy {
  title: string
  supportingText: string
}

export interface LocalClockSnapshot {
  greetingPeriod: GreetingPeriod
  localDate: string
  timeZone: string
  timeZoneOffset: number
  locale: string
  hourCycle: string | undefined
}

export interface LocalClockRuntime {
  now: () => Date
  timeZone: () => string
  locale: () => string
  hourCycle: () => string | undefined
  setTimeout: (callback: () => void, delay: number) => number
  clearTimeout: (timer: number) => void
  subscribe: (callback: () => void) => () => void
}

const greetingCopy: Record<GreetingPeriod, GreetingCopy> = {
  morning: {
    title: 'Good morning',
    supportingText: 'A clear start to whatever matters today.',
  },
  afternoon: {
    title: 'Good afternoon',
    supportingText: "Let's bring a little clarity to your day.",
  },
  evening: {
    title: 'Good evening',
    supportingText: 'Make room for what matters.',
  },
  'late-night': {
    title: 'A quiet moment',
    supportingText: 'A little space to gather your thoughts.',
  },
}

export function getGreetingPeriod(hour: number): GreetingPeriod {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new RangeError('Hour must be an integer from 0 to 23.')
  }
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'late-night'
}

export function getGreetingCopy(period: GreetingPeriod): GreetingCopy {
  return greetingCopy[period]
}

export function getGreetingForDate(date: Date): GreetingCopy {
  return getGreetingCopy(getGreetingPeriod(date.getHours()))
}

function localDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function createLocalClockSnapshot(
  now: Date,
  timeZone: string,
  locale: string,
  hourCycle: string | undefined,
): LocalClockSnapshot {
  return {
    greetingPeriod: getGreetingPeriod(now.getHours()),
    localDate: localDateKey(now),
    timeZone,
    timeZoneOffset: now.getTimezoneOffset(),
    locale,
    hourCycle,
  }
}

function snapshotsEqual(left: LocalClockSnapshot, right: LocalClockSnapshot): boolean {
  return left.greetingPeriod === right.greetingPeriod
    && left.localDate === right.localDate
    && left.timeZone === right.timeZone
    && left.timeZoneOffset === right.timeZoneOffset
    && left.locale === right.locale
    && left.hourCycle === right.hourCycle
}

export function millisecondsUntilNextMinute(now: Date): number {
  const elapsed = now.getSeconds() * 1000 + now.getMilliseconds()
  return 60_000 - elapsed + 1
}

function browserClockRuntime(): LocalClockRuntime {
  return {
    now: () => new Date(),
    timeZone: () => new Intl.DateTimeFormat().resolvedOptions().timeZone,
    locale: () => new Intl.DateTimeFormat().resolvedOptions().locale,
    hourCycle: () => new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle,
    setTimeout: (callback, delay) => window.setTimeout(callback, delay),
    clearTimeout: (timer) => window.clearTimeout(timer),
    subscribe: (callback) => {
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') callback()
      }
      const handleResume = () => callback()

      window.addEventListener('focus', handleResume)
      window.addEventListener('pageshow', handleResume)
      document.addEventListener('visibilitychange', handleVisibilityChange)

      return () => {
        window.removeEventListener('focus', handleResume)
        window.removeEventListener('pageshow', handleResume)
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
    },
  }
}

export function watchLocalClock(
  onChange: (snapshot: LocalClockSnapshot) => void,
  runtime: LocalClockRuntime = browserClockRuntime(),
): () => void {
  let latest = createLocalClockSnapshot(
    runtime.now(),
    runtime.timeZone(),
    runtime.locale(),
    runtime.hourCycle(),
  )
  let timer: number | null = null
  let active = true

  const refresh = () => {
    if (!active) return
    if (timer !== null) {
      runtime.clearTimeout(timer)
      timer = null
    }

    const now = runtime.now()
    const next = createLocalClockSnapshot(
      now,
      runtime.timeZone(),
      runtime.locale(),
      runtime.hourCycle(),
    )
    if (!snapshotsEqual(latest, next)) {
      latest = next
      onChange(next)
    }
    timer = runtime.setTimeout(refresh, millisecondsUntilNextMinute(now))
  }

  const unsubscribe = runtime.subscribe(refresh)
  refresh()

  return () => {
    active = false
    if (timer !== null) runtime.clearTimeout(timer)
    unsubscribe()
  }
}

function parseClockTime(value: string, allowUnmarkedTwelveHour = false): { hour: number; minute: number } | null {
  const match = value.trim().match(/^(\d{1,2})(?::([0-5]\d))?\s*(?:([ap])\.?m\.?)?$/i)
  if (!match) return null

  const hour = Number(match[1])
  const minute = Number(match[2] ?? '0')
  const meridiem = match[3]?.toLowerCase()

  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    return {
      hour: meridiem === 'p' ? (hour % 12) + 12 : hour % 12,
      minute,
    }
  }

  if (hour > 23 || (!allowUnmarkedTwelveHour && hour > 0 && hour <= 12)) return null
  return { hour, minute }
}

export function isAmbiguousLocalTime(value: string): boolean {
  const match = value.trim().match(/^(\d{1,2})(?::[0-5]\d)?$/)
  if (!match) return false
  const hour = Number(match[1])
  return hour >= 1 && hour <= 12
}

export function formatLocalTime(value: string, locale?: string): string {
  const parsed = parseClockTime(value)
  if (!parsed) return value

  const date = new Date(2000, 0, 1, parsed.hour, parsed.minute)
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date)
}

export function formatTaskSchedule(
  task: {
    dueDate?: string
    timeText?: string
    timeQualifier?: 'at' | 'by' | 'around'
    timeNeedsClarification?: boolean
  },
  referenceDate = new Date(),
  locale?: string,
): string {
  const details: string[] = []
  if (task.dueDate) details.push(formatLocalDate(task.dueDate, referenceDate, locale))

  if (task.timeText) {
    const ambiguous = task.timeNeedsClarification ?? isAmbiguousLocalTime(task.timeText)
    const parsed = parseClockTime(task.timeText, task.timeNeedsClarification === false)
    let time = task.timeText
    if (parsed) {
      const date = new Date(2000, 0, 1, parsed.hour, parsed.minute)
      const explicitTwelveHour = task.timeNeedsClarification === false
        && parsed.hour >= 1
        && parsed.hour <= 12
      time = new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
        ...(explicitTwelveHour ? { hour12: true } : {}),
      }).format(date)
      if (explicitTwelveHour) time = time.replace(/\b(am|pm)\b/i, (period) => period.toUpperCase())
    }

    const qualifier = task.timeQualifier === 'by'
      ? 'by '
      : task.timeQualifier === 'around'
        ? 'around '
        : ''
    const clarification = ambiguous ? ' (AM/PM not specified)' : ''
    details.push(`${qualifier}${time}${clarification}`)
  }

  return details.join(' · ')
}

function parseLocalDate(value: string): Date | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

export function formatLocalDate(value: string, referenceDate = new Date(), locale?: string): string {
  const date = parseLocalDate(value)
  if (!date) return value

  const dueDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  const dayDifference = Math.round((dueDay.getTime() - today.getTime()) / 86_400_000)
  if (dayDifference >= -1 && dayDifference <= 1) {
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(dayDifference, 'day')
    return relative.charAt(0).toLocaleUpperCase(locale) + relative.slice(1)
  }

  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date)
}
