export type StudyBlockKind = 'study' | 'break' | 'revision' | 'practice'

export interface StudentStudyRequirements {
  subjects: string[]
  availableDailyHours: number | null
  collegeWorkTimings: string
  deadlineDate: string
  difficultSubjects: string[]
  priorityTopics: Record<string, string[]>
}

export interface StudySession {
  id: string
  kind: StudyBlockKind
  title: string
  durationMinutes: number
  subject?: string
  topic?: string
}

export interface StudyDay {
  date: string
  windowLabel?: string
  sessions: StudySession[]
}

export interface StudentStudyPlan {
  requirements: StudentStudyRequirements
  days: StudyDay[]
  generatedAt: string
  approvedAt?: string
}

export type StudyRequirementsResult =
  | { ok: true; requirements: StudentStudyRequirements; message: null }
  | { ok: false; requirements: StudentStudyRequirements; message: string }

export const emptyStudentRequirements = (): StudentStudyRequirements => ({
  subjects: [],
  availableDailyHours: null,
  collegeWorkTimings: '',
  deadlineDate: '',
  difficultSubjects: [],
  priorityTopics: {},
})

const cleanList = (value: string) => [...new Set(value.split(/[,;]|\s+and\s+|\s*&\s*/i).map((part) => part.trim().replace(/[.!?]+$/, '')).filter(Boolean))]

function localDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function parseDeadline(value: string, now: Date): string {
  const iso = value.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1]
  if (iso) return iso
  const numeric = value.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/)
  if (numeric) {
    const day = Number(numeric[1]); const month = Number(numeric[2]); const year = Number(numeric[3])
    const candidate = new Date(year, month - 1, day)
    return candidate.getFullYear() === year && candidate.getMonth() === month - 1 && candidate.getDate() === day
      ? localDateString(candidate) : ''
  }
  const monthNames: Record<string, number> = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11 }
  const named = value.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{4})\b/i)
    ?? value.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i)
  if (named) {
    const day = Number(/^\d/.test(named[1]) ? named[1] : named[2])
    const monthText = /^\d/.test(named[1]) ? named[2] : named[1]
    const year = Number(named[3])
    const month = monthNames[monthText.toLowerCase().slice(0, 3)]
    const date = new Date(year, month, day)
    return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? localDateString(date) : ''
  }
  const relative = value.match(/\b(?:in|within|after|mein|baad)\s+(\d+)\s+(days?|din|weeks?|haft(?:e|on))\b/i)
  if (relative) {
    const multiplier = /week|haft/i.test(relative[2]) ? 7 : 1
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(relative[1]) * multiplier)
    return localDateString(date)
  }
  return ''
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^$()|[\]\\]/g, '\\$&')
}

export function parseStudentRequirements(text: string, now = new Date()): StudentStudyRequirements {
  const requirements = emptyStudentRequirements()
  const subjectMatch = text.match(/\b(?:my\s+)?(?:subjects?|vishay)\s*(?:are|include|:)?\s*([^\n.!?]+)/i)
    ?? text.match(/\b(?:i\s+(?:study|need to study|have to study|have)|padhne ke subjects)\s+(.+?)(?=,?\s+(?:and\s+)?(?:i can|can study|i have|my college|my work|my exam|college timings?|work timings?|exam|deadline|daily|roz|i am|i'm|focus on)\b|[.!?;\n]|$)/i)
  if (subjectMatch) {
    const subjectText = subjectMatch[1].replace(/\b(?:for my exam|for exams|for the exam)\b.*$/i, '').trim()
    requirements.subjects = cleanList(subjectText)
  }

  const hoursMatch = text.match(/(?:available(?:\s+study)?\s+hours?|daily\s+study\s+hours?|study\s+hours?|i can study|i have|roz\s+ki\s+padhai|daily|roz)\s*:?\s*(?:for\s+)?(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|ghante?)\b/i)
    ?? text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|ghante?)\s*(?:per\s+day|a\s+day|each\s+day|daily|roz|available|for\s+study)/i)
  if (hoursMatch) requirements.availableDailyHours = Number(hoursMatch[1])

  const scheduleMatch = text.match(/(?:college(?:\s*\/\s*work)?\s*(?:timings?|schedule|hours?)|work\s*(?:timings?|schedule|hours?)|college\s*time|office\s*time)\s*:\s*([^\n]+)/i)
    ?? text.match(/\b(?:my\s+)?(?:college|work|office)\s+(?:is\s+)?(?:from\s+)?([^\n.!?]+)/i)
  if (/\b(?:no college(?: or work)?|no work|no classes|nothing scheduled)\b/i.test(text)) requirements.collegeWorkTimings = 'None'
  else if (scheduleMatch) requirements.collegeWorkTimings = scheduleMatch[1].trim()

  const dateExpression = '(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\s+\\d{4}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|(?:in|within|after)\\s+\\d+\\s+(?:days?|weeks?))'
  const deadlineMatch = text.match(new RegExp('(?:exam\\s*(?:date)?|deadline|preparation deadline)\\s*(?:is|on|by|:)?\\s*(' + dateExpression + ')', 'i'))
    ?? text.match(new RegExp('(?:exam|test|paper)\\s+(?:is\\s+)?(?:on|by)\\s+(' + dateExpression + ')', 'i'))
  if (deadlineMatch) requirements.deadlineDate = parseDeadline(deadlineMatch[1], now)

  const difficultMatch = text.match(/(?:difficult\s*subjects?|weak\s*subjects?|mushkil\s*subjects?|kamzor\s*subjects?)\s*:\s*([^\n.!?]+)/i)
  if (difficultMatch) requirements.difficultSubjects = cleanList(difficultMatch[1])
  else {
    const difficultSubjects = requirements.subjects.filter((subject) =>
      new RegExp('\\b' + escapeRegExp(subject) + '\\b\\s+(?:is|feels)\\s+(?:difficult|hard|tough)', 'i').test(text))
    if (difficultSubjects.length) requirements.difficultSubjects = difficultSubjects
    else {
      const weak = text.match(/\b(?:i am weak in|i struggle with|mushkil lagta hai)\s+([^.!?\n]+)/i)
      if (weak) requirements.difficultSubjects = cleanList(weak[1])
    }
  }

  const topicsMatch = text.match(/(?:priority\s*topics?|important\s*topics?|priorit(?:y|ies)\s*topics?|zaroori\s*topics?)\s*:\s*([^\n.!?]+)/i)
    ?? text.match(/\b(?:focus on|prioriti[sz]e)\s+([^.!?\n]+)/i)
  if (topicsMatch) {
    for (const entry of topicsMatch[1].split(';')) {
      const separator = entry.indexOf(':') >= 0 ? ':' : entry.indexOf('-') >= 0 ? '-' : ''
      if (!separator) continue
      const [subject, topics] = entry.split(separator, 2)
      if (subject.trim() && topics.trim()) requirements.priorityTopics[subject.trim()] = cleanList(topics)
    }
    if (Object.keys(requirements.priorityTopics).length === 0) {
      for (const subject of requirements.subjects) {
        const match = topicsMatch[1].match(new RegExp('([^;,.]+?)\\s+in\\s+' + escapeRegExp(subject) + '\\b', 'i'))
        if (match) requirements.priorityTopics[subject] = cleanList(match[1])
      }
    }
  }
  return requirements
}
export function validateStudentRequirements(requirements: StudentStudyRequirements, now = new Date()): StudyRequirementsResult {
  const normalized = {
    ...requirements,
    subjects: cleanList(requirements.subjects.join(',')),
    difficultSubjects: cleanList(requirements.difficultSubjects.join(',')),
    collegeWorkTimings: requirements.collegeWorkTimings.trim(),
  }
  const missing: string[] = []
  if (normalized.subjects.length === 0) missing.push('subjects')
  if (normalized.availableDailyHours === null) missing.push('daily study hours')
  if (!normalized.collegeWorkTimings) missing.push('college/work timings (or “None”)')
  if (!normalized.deadlineDate) missing.push('exam or preparation deadline (use YYYY-MM-DD)')
  if (missing.length) return { ok: false, requirements: normalized, message: `Please add ${missing.join(', ')} before generating your timetable.` }
  if (normalized.subjects.length > 12 || normalized.subjects.some((subject) => subject.length > 80)) {
    return { ok: false, requirements: normalized, message: 'Enter up to 12 subjects, each no longer than 80 characters.' }
  }
  if (normalized.availableDailyHours === null || !Number.isFinite(normalized.availableDailyHours)
    || normalized.availableDailyHours < 0.5 || normalized.availableDailyHours > 12) {
    return { ok: false, requirements: normalized, message: 'Daily study availability must be between 0.5 and 12 hours.' }
  }
  if (normalized.collegeWorkTimings.length > 240) return { ok: false, requirements: normalized, message: 'Keep college/work timings under 240 characters.' }
  const date = new Date(`${normalized.deadlineDate}T00:00:00`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized.deadlineDate)
    || Number.isNaN(date.getTime()) || localDateString(date) !== normalized.deadlineDate) {
    return { ok: false, requirements: normalized, message: 'Enter a real exam or preparation deadline in YYYY-MM-DD format.' }
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (date < today) return { ok: false, requirements: normalized, message: 'That deadline has passed. Enter today or a future date.' }
  const subjectNames = new Set(normalized.subjects.map((subject) => subject.toLocaleLowerCase()))
  const unknownDifficult = normalized.difficultSubjects.filter((subject) => !subjectNames.has(subject.toLocaleLowerCase()))
  const unknownTopics = Object.keys(normalized.priorityTopics).filter((subject) => !subjectNames.has(subject.toLocaleLowerCase()))
  if (unknownDifficult.length || unknownTopics.length) {
    return { ok: false, requirements: normalized, message: `Add ${[...unknownDifficult, ...unknownTopics].join(', ')} to Subjects first, or remove it from the difficulty/topic fields.` }
  }
  if (Object.values(normalized.priorityTopics).some((topics) => topics.some((topic) => topic.length > 120))) {
    return { ok: false, requirements: normalized, message: 'Keep each priority topic under 120 characters.' }
  }
  return { ok: true, requirements: normalized, message: null }
}

export interface StudentPlannerUnderstanding {
  requirements: StudentStudyRequirements
  followUp: string | null
  validationMessage: string | null
  plan: StudentStudyPlan | null
}

function followUpFor(requirements: StudentStudyRequirements, validation: StudyRequirementsResult): string | null {
  if (requirements.subjects.length === 0) return 'Which subjects should I include?'
  if (requirements.availableDailyHours === null) return 'How many hours can you study each day?'
  if (requirements.availableDailyHours < 0.5 || requirements.availableDailyHours > 12 || !Number.isFinite(requirements.availableDailyHours)) {
    return 'How many hours can you study each day, up to 12?'
  }
  if (!requirements.collegeWorkTimings.trim()) return 'What are your college or work timings? You can say “none”.'
  if (!requirements.deadlineDate) return 'When is your exam or preparation deadline? Please include the year.'
  if (!validation.ok && /deadline has passed|real exam or preparation deadline/i.test(validation.message)) {
    return 'What is your future exam or preparation deadline? Please include the year.'
  }
  if (!validation.ok && /add .* to Subjects first/i.test(validation.message)) {
    return 'Which of your subjects is difficult, or which subject should that topic go with?'
  }
  return null
}

export function understandStudentPlannerConversation(
  messages: string[],
  currentInput = '',
  now = new Date(),
): StudentPlannerUnderstanding {
  const transcript = [...messages, currentInput].filter((message) => message.trim()).join('\n')
  const requirements = parseStudentRequirements(transcript, now)
  const validation = validateStudentRequirements(requirements, now)
  const followUp = followUpFor(requirements, validation)
  return {
    requirements: validation.requirements,
    followUp,
    validationMessage: validation.ok ? null : followUp ? null : validation.message,
    plan: validation.ok ? generateStudentStudyPlan(validation.requirements, now) : null,
  }
}

function plusDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

function collegeWindowForDay(requirements: StudentStudyRequirements, day: Date): string {
  if (/^(?:none|no college|no work)$/i.test(requirements.collegeWorkTimings.trim())) return 'Flexible study time'
  const schedule = requirements.collegeWorkTimings.toLowerCase()
  const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  const shortNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
  const namedDays = weekdayNames.flatMap((name, index) => {
    const expression = new RegExp(`\\b(?:${name}|${shortNames[index]}(?:s)?)\\b`, 'i')
    return expression.test(schedule) ? [index] : []
  })
  let scheduledDays: number[] | null = null
  if (/\bweekdays\b|\bmon(?:day)?\s*(?:-|to|through)\s*fri(?:day)?\b/i.test(schedule)) scheduledDays = [1, 2, 3, 4, 5]
  else if (/\bweekends\b|\bsat(?:urday)?\s*(?:-|to|through)\s*sun(?:day)?\b/i.test(schedule)) scheduledDays = [0, 6]
  else if (namedDays.length) scheduledDays = namedDays
  if (!scheduledDays) return 'Around college/work'
  if (!scheduledDays.includes(day.getDay())) return 'Open study window'
  const range = requirements.collegeWorkTimings.match(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\s*(?:-|to|through|–)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i)
  return range ? `After college/work (after ${range[1].toUpperCase()})` : 'After college/work'
}

export function generateStudentStudyPlan(requirements: StudentStudyRequirements, now = new Date()): StudentStudyPlan {
  const validation = validateStudentRequirements(requirements, now)
  if (!validation.ok) throw new Error(validation.message)
  const normalized = validation.requirements
  const dailyMinutes = Math.floor((normalized.availableDailyHours ?? 0) * 60)
  const breakCount = Math.max(0, Math.floor((dailyMinutes - 30) / 55))
  const breakMinutes = 10
  const activeMinutes = Math.max(30, dailyMinutes - (breakCount * breakMinutes))
  const topicsBySubject = new Map(normalized.subjects.map((subject) => [
    subject,
    normalized.priorityTopics[subject] ?? Object.entries(normalized.priorityTopics).find(([name]) => name.toLocaleLowerCase() === subject.toLocaleLowerCase())?.[1] ?? [],
  ]))
  const subjects = normalized.subjects
  const difficult = new Set(normalized.difficultSubjects.map((subject) => subject.toLocaleLowerCase()))
  const weighted = subjects.flatMap((subject) => difficult.has(subject.toLocaleLowerCase()) ? [subject, subject] : [subject])
  let cursor = 0
  const days: StudyDay[] = Array.from({ length: 7 }, (_, dayIndex) => {
    const date = plusDays(now, dayIndex)
    const untilDeadline = Math.round((new Date(`${normalized.deadlineDate}T00:00:00`).getTime() - new Date(`${localDateString(date)}T00:00:00`).getTime()) / 86_400_000)
    const finalReviewDay = untilDeadline >= 0 && untilDeadline <= 1
    const revisionMinutes = Math.min(finalReviewDay ? 30 : 20, Math.max(10, Math.floor(activeMinutes * (finalReviewDay ? 0.25 : 0.15))))
    const practiceMinutes = Math.min(finalReviewDay ? 35 : 25, Math.max(10, Math.floor(activeMinutes * (finalReviewDay ? 0.28 : 0.18))))
    const focusMinutes = Math.max(10, activeMinutes - revisionMinutes - practiceMinutes)
    const studyBlockCount = Math.max(1, Math.ceil(focusMinutes / 45))
    const baseBlock = Math.floor(focusMinutes / studyBlockCount)
    const remainder = focusMinutes % studyBlockCount
    const sessions: StudySession[] = []
    for (let index = 0; index < studyBlockCount; index++) {
      const subject = weighted[cursor++ % weighted.length]
      const topics = topicsBySubject.get(subject) ?? []
      sessions.push({
        id: `d${dayIndex + 1}-study-${index + 1}`,
        kind: 'study',
        title: `Focused study · ${subject}`,
        durationMinutes: baseBlock + (index < remainder ? 1 : 0),
        subject,
        ...(topics.length ? { topic: topics[(dayIndex + index) % topics.length] } : {}),
      })
      if (index < breakCount && index < studyBlockCount - 1) {
        sessions.push({ id: `d${dayIndex + 1}-break-${index + 1}`, kind: 'break', title: 'Rest away from your desk', durationMinutes: breakMinutes })
      }
    }
    const reviewSubject = weighted[cursor++ % weighted.length]
    sessions.push({ id: `d${dayIndex + 1}-revision`, kind: 'revision', title: `${finalReviewDay ? 'Final revision' : 'Review earlier notes'} · ${reviewSubject}`, durationMinutes: revisionMinutes, subject: reviewSubject })
    const practiceSubject = weighted[cursor++ % weighted.length]
    sessions.push({ id: `d${dayIndex + 1}-practice`, kind: 'practice', title: `${finalReviewDay ? 'Timed practice questions' : 'Practice questions'} · ${practiceSubject}`, durationMinutes: practiceMinutes, subject: practiceSubject })
    return { date: localDateString(date), windowLabel: collegeWindowForDay(normalized, date), sessions }
  })
  return { requirements: normalized, days, generatedAt: now.toISOString() }
}

export function editStudySession(plan: StudentStudyPlan, dayIndex: number, sessionId: string, updates: Partial<Pick<StudySession, 'title' | 'durationMinutes' | 'subject' | 'topic'>>): StudentStudyPlan {
  const day = plan.days[dayIndex]
  if (!day) throw new Error('That study day does not exist.')
  let found = false
  const days = plan.days.map((candidate, index) => index === dayIndex ? {
    ...candidate,
    sessions: candidate.sessions.map((session) => {
      if (session.id !== sessionId) return session
      found = true
      return { ...session, ...updates }
    }),
  } : candidate)
  if (!found) throw new Error('That study block does not exist.')
  const next = { ...plan, days }
  const validation = validateStudentStudyPlan(next)
  if (!validation.ok) throw new Error(validation.message)
  return next
}

export function validateStudentStudyPlan(value: unknown, now = new Date()): StudyRequirementsResult {
  if (!value || typeof value !== 'object') return { ok: false, requirements: emptyStudentRequirements(), message: 'The timetable is invalid.' }
  const plan = value as StudentStudyPlan
  const requirements = validateStudentRequirements(plan.requirements, now)
  if (!requirements.ok) return requirements
  if (!Array.isArray(plan.days) || plan.days.length !== 7) return { ok: false, requirements: requirements.requirements, message: 'The timetable must contain seven days.' }
  for (const day of plan.days) {
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day.date) || !Array.isArray(day.sessions) || day.sessions.length === 0) {
      return { ok: false, requirements: requirements.requirements, message: 'Each timetable day needs a date and study blocks.' }
    }
    let minutes = 0
    for (const session of day.sessions) {
      if (!session || !['study', 'break', 'revision', 'practice'].includes(session.kind)
        || typeof session.title !== 'string' || !session.title.trim() || !Number.isInteger(session.durationMinutes)
        || session.durationMinutes < 5 || session.durationMinutes > 180) {
        return { ok: false, requirements: requirements.requirements, message: 'Study blocks need a title and a duration between 5 and 180 minutes.' }
      }
      if (session.subject && !requirements.requirements.subjects.some((subject) => subject.toLocaleLowerCase() === session.subject?.toLocaleLowerCase())) {
        return { ok: false, requirements: requirements.requirements, message: `Unknown subject “${session.subject}” in the timetable.` }
      }
      minutes += session.durationMinutes
    }
    if (minutes > (requirements.requirements.availableDailyHours ?? 0) * 60) {
      return { ok: false, requirements: requirements.requirements, message: 'A day exceeds your available study time. Shorten or remove a block before saving.' }
    }
  }
  return { ok: true, requirements: requirements.requirements, message: null }
}

export type StudentPlanStorageAdapter = Pick<Storage, 'getItem' | 'setItem'>
export const STUDENT_PLAN_STORAGE_KEY = 'shivora:student-study-plan:v1'

export function readStudentStudyPlan(storage: StudentPlanStorageAdapter = localStorage): StudentStudyPlan | null {
  try {
    const raw = storage.getItem(STUDENT_PLAN_STORAGE_KEY)
    if (!raw) return null
    const plan: unknown = JSON.parse(raw)
    if (!plan || typeof plan !== 'object' || !('requirements' in plan)) return null
    const deadline = (plan as StudentStudyPlan).requirements?.deadlineDate
    const validationDate = /^\d{4}-\d{2}-\d{2}$/.test(deadline ?? '') ? new Date(`${deadline}T00:00:00`) : new Date()
    return validateStudentStudyPlan(plan, validationDate).ok ? plan as StudentStudyPlan : null
  } catch {
    return null
  }
}

export function writeApprovedStudentStudyPlan(plan: StudentStudyPlan, storage: StudentPlanStorageAdapter = localStorage): { ok: boolean; error: string | null } {
  const validation = validateStudentStudyPlan(plan)
  if (!validation.ok) return { ok: false, error: validation.message }
  if (!plan.approvedAt) return { ok: false, error: 'Approve the timetable before saving it.' }
  try {
    storage.setItem(STUDENT_PLAN_STORAGE_KEY, JSON.stringify(plan))
    return { ok: true, error: null }
  } catch {
    return { ok: false, error: 'Could not save the approved timetable on this device. Check device storage and try again.' }
  }
}
