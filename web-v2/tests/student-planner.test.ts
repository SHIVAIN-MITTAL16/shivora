import assert from 'node:assert/strict'
import test from 'node:test'
import {
  STUDENT_PLAN_STORAGE_KEY,
  editStudySession,
  emptyStudentRequirements,
  generateStudentStudyPlan,
  parseStudentRequirements,
  understandStudentPlannerConversation,
  readStudentStudyPlan,
  validateStudentRequirements,
  validateStudentStudyPlan,
  writeApprovedStudentStudyPlan,
  type StudentStudyPlan,
  type StudentStudyRequirements,
} from '../src/intelligence/student-planner.ts'

function dateAfter(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dateAtOffset(days: number) { return dateAfter(days) }

function requirements(): StudentStudyRequirements {
  return {
    subjects: ['Physics', 'Chemistry', 'Math'],
    availableDailyHours: 2,
    collegeWorkTimings: 'Mon-Fri 9 AM-3 PM',
    deadlineDate: dateAfter(10),
    difficultSubjects: ['Physics'],
    priorityTopics: { Physics: ['Mechanics'], Chemistry: ['Organic chemistry'] },
  }
}

class MemoryStorage {
  values = new Map<string, string>()
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
}

test('parses English and Hinglish student requirements without filling missing data', () => {
  const parsed = parseStudentRequirements([
    'Subjects: Physics, Chemistry, Math',
    'Roz 3 ghante',
    'College/work timings: Mon-Fri 9 AM-3 PM',
    `Exam date: ${dateAfter(12)}`,
    'Difficult subjects: Physics',
    'Priority topics: Physics: Mechanics; Chemistry - Organic chemistry',
  ].join('\n'))
  assert.deepEqual(parsed.subjects, ['Physics', 'Chemistry', 'Math'])
  assert.equal(parsed.availableDailyHours, 3)
  assert.equal(parsed.collegeWorkTimings, 'Mon-Fri 9 AM-3 PM')
  assert.equal(parsed.difficultSubjects[0], 'Physics')
  assert.deepEqual(parsed.priorityTopics.Physics, ['Mechanics'])

  const incomplete = parseStudentRequirements('I need help to study for exams.')
  assert.deepEqual(incomplete.subjects, [])
  assert.equal(incomplete.availableDailyHours, null)
  assert.equal(validateStudentRequirements(incomplete).ok, false)
})

test('understands a natural conversational request without field labels', () => {
  const now = new Date(2026, 5, 1, 12)
  const understood = understandStudentPlannerConversation([], 'I study Physics and Chemistry. I can study 3 hours daily. My college is from 9 AM to 2 PM, Monday to Friday. My exam is on June 20, 2026. Physics is difficult. Focus on Mechanics in Physics.', now)
  assert.deepEqual(understood.requirements.subjects, ['Physics', 'Chemistry'])
  assert.equal(understood.requirements.availableDailyHours, 3)
  assert.match(understood.requirements.collegeWorkTimings, /9 AM to 2 PM/)
  assert.equal(understood.requirements.deadlineDate, '2026-06-20')
  assert.deepEqual(understood.requirements.difficultSubjects, ['Physics'])
  assert.deepEqual(understood.requirements.priorityTopics.Physics, ['Mechanics'])
})

test('keeps details across conversation turns and asks only for the next missing detail', () => {
  const now = new Date(2026, 5, 1, 12)
  const first = understandStudentPlannerConversation(['I study Biology and Chemistry.'], 'I can study 2 hours daily.', now)
  assert.equal(first.followUp, 'What are your college or work timings? You can say “none”.')
  assert.deepEqual(first.requirements.subjects, ['Biology', 'Chemistry'])
  const second = understandStudentPlannerConversation(['I study Biology and Chemistry.', 'I can study 2 hours daily.', 'My college is 9 AM to 3 PM on weekdays.'], '', now)
  assert.equal(second.followUp, 'When is your exam or preparation deadline? Please include the year.')
  assert.equal(second.requirements.availableDailyHours, 2)
  assert.deepEqual(second.requirements.subjects, ['Biology', 'Chemistry'])
  const complete = understandStudentPlannerConversation(['I study Biology and Chemistry.', 'I can study 2 hours daily.', 'My college is 9 AM to 3 PM on weekdays.'], 'My exam is on June 18, 2026.', now)
  assert.equal(complete.followUp, null)
  assert.ok(complete.plan)
})

test('automatically prepares a deterministic plan only after all essential details are known', () => {
  const now = new Date(2026, 5, 1, 12)
  const incomplete = understandStudentPlannerConversation([], 'I study History. I have 2 hours each day.', now)
  assert.equal(incomplete.plan, null)
  assert.match(incomplete.followUp ?? '', /college or work timings/)
  const complete = understandStudentPlannerConversation([], 'I study History. I have 2 hours each day. No college or work. My exam is June 21, 2026.', now)
  assert.equal(complete.plan?.days.length, 7)
  assert.equal(complete.plan?.requirements.subjects.includes('History'), true)
})

test('validates missing, invalid and past essential requirements safely', () => {
  assert.match(validateStudentRequirements(emptyStudentRequirements()).message ?? '', /subjects.*daily study hours.*college\/work.*deadline/i)
  const invalid = { ...requirements(), availableDailyHours: 13 }
  assert.match(validateStudentRequirements(invalid).message ?? '', /between 0.5 and 12/)
  const past = { ...requirements(), deadlineDate: '2000-01-01' }
  assert.match(validateStudentRequirements(past).message ?? '', /deadline has passed/)
})

test('generates seven personalised days with breaks, revision, practice and bounded workload', () => {
  const plan = generateStudentStudyPlan(requirements())
  assert.equal(plan.days.length, 7)
  assert.equal(plan.days[0].sessions.some((session) => session.kind === 'break'), true)
  assert.equal(plan.days[0].sessions.some((session) => session.kind === 'revision'), true)
  assert.equal(plan.days[0].sessions.some((session) => session.kind === 'practice'), true)
  assert.equal(plan.days.flatMap((day) => day.sessions).some((session) => session.subject === 'Physics'), true)
  const scheduleAware = generateStudentStudyPlan({ ...requirements(), deadlineDate: '2026-06-25' }, new Date(2026, 5, 1, 12))
  assert.match(scheduleAware.days[0].windowLabel ?? '', /After college\/work \(after 3 PM\)/)
  assert.equal(scheduleAware.days[5].windowLabel, 'Open study window')
  for (const day of plan.days) assert.ok(day.sessions.reduce((sum, session) => sum + session.durationMinutes, 0) <= 120)

  const nearDeadline = generateStudentStudyPlan({ ...requirements(), deadlineDate: dateAfter(1) })
  const finalRevision = nearDeadline.days[0].sessions.find((session) => session.kind === 'revision')!
  const regularRevision = nearDeadline.days[2].sessions.find((session) => session.kind === 'revision')!
  assert.match(finalRevision.title, /Final revision/)
  assert.ok(finalRevision.durationMinutes > regularRevision.durationMinutes)
  for (const day of nearDeadline.days) assert.ok(day.sessions.reduce((sum, session) => sum + session.durationMinutes, 0) <= 120)
})

test('editing a block is validated and the approved plan survives local persistence', () => {
  const plan = generateStudentStudyPlan(requirements())
  const firstStudy = plan.days[0].sessions.find((session) => session.kind === 'study')!
  const edited = editStudySession(plan, 0, firstStudy.id, { topic: 'Forces and motion', durationMinutes: firstStudy.durationMinutes - 5 })
  assert.equal(edited.days[0].sessions.find(({ id }) => id === firstStudy.id)?.topic, 'Forces and motion')
  assert.equal(validateStudentStudyPlan(edited).ok, true)

  const storage = new MemoryStorage()
  assert.equal(storage.getItem(STUDENT_PLAN_STORAGE_KEY), null, 'draft generation and edits must not persist')
  const notApproved = writeApprovedStudentStudyPlan(edited, storage)
  assert.equal(notApproved.ok, false)
  assert.equal(storage.getItem(STUDENT_PLAN_STORAGE_KEY), null)

  const approved: StudentStudyPlan = { ...edited, approvedAt: new Date().toISOString() }
  assert.deepEqual(writeApprovedStudentStudyPlan(approved, storage), { ok: true, error: null })
  assert.deepEqual(readStudentStudyPlan(storage), approved)

  const expiredSavedPlan = { ...approved, requirements: { ...approved.requirements, deadlineDate: dateAtOffset(-1) } }
  storage.setItem(STUDENT_PLAN_STORAGE_KEY, JSON.stringify(expiredSavedPlan))
  assert.deepEqual(readStudentStudyPlan(storage), expiredSavedPlan, 'an approved plan remains available after its deadline passes')
})
