export interface MedicineReminderProposalInput {
  title: string
  timeText: string
  recurrence: 'daily' | 'once'
  dueDate: string
  requestText: string
}

export interface MedicineReminderUnderstanding {
  question: string | null
  proposal: MedicineReminderProposalInput | null
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function findTime(text: string): { value: string | null; ambiguous: boolean } {
  const meridiem = text.match(/\b(?:at\s*)?(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b/i)
  if (meridiem) {
    const hour = Number(meridiem[1])
    const minute = Number(meridiem[2] ?? '0')
    if (hour < 1 || hour > 12) return { value: null, ambiguous: false }
    const suffix = meridiem[3]?.toLowerCase().startsWith('p') ? 'PM' : 'AM'
    return { value: `${hour}:${String(minute).padStart(2, '0')} ${suffix}`, ambiguous: false }
  }
  const twentyFour = text.match(/\bat\s+([01]?\d|2[0-3]):([0-5]\d)\b/i)
  if (twentyFour) return { value: `${String(Number(twentyFour[1])).padStart(2, '0')}:${twentyFour[2]}`, ambiguous: false }
  const ambiguous = /\bat\s+\d{1,2}(?::\d{2})?\b/i.test(text) || /^\s*\d{1,2}(?::\d{2})?\s*$/.test(text)
  return { value: null, ambiguous }
}

function medicineTitle(messages: string[]): string {
  const request = messages.find((message) => /\b(?:remind|reminder|medicine|medication|tablet|pill)\b/i.test(message)) ?? messages[0] ?? ''
  return request
    .replace(/^\s*(?:please\s+)?(?:remind me to|remind me|set (?:a )?reminder to|medicine reminder(?: for| to)?)\s*/i, '')
    .replace(/\b(?:at\s*)?\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\b/gi, ' ')
    .replace(/\bat\s+(?:[01]?\d|2[0-3]):[0-5]\d\b/gi, ' ')
    .replace(/\b(?:every day|everyday|daily|roz|har din|once|one[- ]time|one time only)\b/gi, ' ')
    .replace(/\b(?:on\s+)?\d{4}-\d{2}-\d{2}\b/gi, ' ')
    .replace(/[,.!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function understandMedicineReminder(messages: string[], currentInput = '', now = new Date()): MedicineReminderUnderstanding {
  const all = [...messages, currentInput].map((message) => message.trim()).filter(Boolean)
  if (all.length === 0) return { question: null, proposal: null }
  const combined = all.join(' ')
  const title = medicineTitle(all)
  if (!title) return { question: 'What medicine reminder should I prepare, using the instructions you were given?', proposal: null }
  const time = findTime(combined)
  if (!time.value) return { question: time.ambiguous ? 'Should that time be AM or PM? I will not guess.' : 'What exact time should I use?', proposal: null }

  const daily = /\b(?:every day|everyday|daily|roz|har din)\b/i.test(combined)
  const once = /\b(?:once|one[- ]time|one time only|just this once)\b/i.test(combined)
  const unsupportedRepeat = /\b(?:weekly|every week|every other day|alternate days|twice a day|two times a day)\b/i.test(combined)
  if (unsupportedRepeat) return { question: 'I can set a daily or one-time reminder. Which of those did you mean?', proposal: null }
  if (!daily && !once) return { question: 'Should this repeat every day or be a one-time reminder?', proposal: null }

  const displayTime = time.value.match(/^(\d{1,2}):(\d{2})\s+(AM|PM)$/i)
  const clockTime = time.value.match(/^(\d{2}):(\d{2})$/)
  if (!displayTime && !clockTime) return { question: 'What exact time should I use?', proposal: null }
  let hour = Number(displayTime?.[1] ?? clockTime?.[1])
  const minute = Number(displayTime?.[2] ?? clockTime?.[2])
  if (displayTime?.[3]?.toUpperCase() === 'PM' && hour < 12) hour += 12
  if (displayTime?.[3]?.toUpperCase() === 'AM' && hour === 12) hour = 0
  let due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute)
  if (due.getTime() <= now.getTime()) due.setDate(due.getDate() + 1)
  const dueDate = localDate(due)
  const requestText = `Remind me to ${title} at ${time.value}${daily ? ' every day' : ` on ${dueDate}`}.`
  return {
    question: null,
    proposal: { title: title[0]?.toUpperCase() + title.slice(1), timeText: time.value, recurrence: daily ? 'daily' : 'once', dueDate, requestText },
  }
}
