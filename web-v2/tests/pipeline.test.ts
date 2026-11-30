import assert from 'node:assert/strict'
import test from 'node:test'
import { executeCreateTasks } from '../src/intelligence/execute.ts'
import { removeMemory, upsertMemory } from '../src/intelligence/memory.ts'
import { runIntelligencePipeline } from '../src/intelligence/pipeline.ts'
import { readPlannerState, writePlannerState, type PlannerStorageAdapter } from '../src/intelligence/storage.ts'
import type { MemoryRecord, PipelineRequest, PlannerState, TaskRecord } from '../src/intelligence/types.ts'
import {
  approveVoicePlan,
  createVoiceSubmissionGate,
  interpretVoiceTranscript,
  voiceActionStatusForApproval,
  voiceActionStatusForResult,
} from '../src/intelligence/voice-workflow.ts'
import {
  createLocalClockSnapshot,
  formatLocalDate,
  formatLocalTime,
  formatTaskSchedule,
  getGreetingForDate,
  isAmbiguousLocalTime,
  millisecondsUntilNextMinute,
  watchLocalClock,
  type LocalClockRuntime,
  type LocalClockSnapshot,
} from '../src/lib/local-time.ts'
import {
  createReminderScheduleInput,
  isNativeReminderBridgeAvailable,
  listNativeReminders,
  scheduleNativeReminder,
} from '../src/lib/native-reminders.ts'

function request(text: string, pendingClarification?: PipelineRequest['context']['pendingClarification']): PipelineRequest {
  return {
    requestId: 'test-request',
    text,
    receivedAt: '2026-05-04T08:00:00.000Z',
    context: pendingClarification ? { pendingClarification } : {},
  }
}

function fakeClockRuntime(initialDate: Date) {
  let now = initialDate
  let timeZone = 'America/Los_Angeles'
  let locale = 'en-US'
  let hourCycle = 'h12'
  let resume: (() => void) | undefined
  let nextTimerId = 0
  const timers = new Map<number, () => void>()
  const delays = new Map<number, number>()

  const runtime: LocalClockRuntime = {
    now: () => now,
    timeZone: () => timeZone,
    locale: () => locale,
    hourCycle: () => hourCycle,
    setTimeout: (callback, delay) => {
      const id = ++nextTimerId
      timers.set(id, callback)
      delays.set(id, delay)
      return id
    },
    clearTimeout: (id) => {
      timers.delete(id)
      delays.delete(id)
    },
    subscribe: (callback) => {
      resume = callback
      return () => {
        resume = undefined
      }
    },
  }

  return {
    runtime,
    setNow: (value: Date) => { now = value },
    setTimeZone: (value: string) => { timeZone = value },
    setLocale: (value: string) => { locale = value },
    setHourCycle: (value: string) => { hourCycle = value },
    resume: () => resume?.(),
    runNextTimer: () => {
      const entry = timers.entries().next().value as [number, () => void] | undefined
      if (!entry) throw new Error('No scheduled clock update.')
      timers.delete(entry[0])
      delays.delete(entry[0])
      entry[1]()
    },
    nextDelay: () => delays.values().next().value as number | undefined,
    pendingTimers: () => timers.size,
    hasResumeListener: () => resume !== undefined,
  }
}

test('rejects empty and oversized requests explicitly', () => {
  assert.equal(runIntelligencePipeline(request('  ')).kind, 'invalid')
  const result = runIntelligencePipeline(request('a'.repeat(1001)))
  assert.equal(result.kind, 'invalid')
})

test('asks to shorten task details that exceed the saved task limit', () => {
  const result = runIntelligencePipeline(request(`Plan my day: ${'x'.repeat(161)}`))
  assert.equal(result.kind, 'clarification')
  if (result.kind === 'clarification') assert.match(result.message, /160 characters/)
})

test('clarifies plan requests without tasks and accepts the follow-up as temporary context', () => {
  const first = runIntelligencePipeline(request('Plan my day'))
  assert.equal(first.kind, 'clarification')
  if (first.kind !== 'clarification') return

  const followUp = runIntelligencePipeline({
    ...request('Email Riya and buy groceries tomorrow'),
    context: first.nextContext,
  }, { now: new Date('2026-05-04T08:00:00') })

  assert.equal(followUp.kind, 'proposal')
  if (followUp.kind !== 'proposal') return
  assert.deepEqual(followUp.plan.tasks.map(({ title }) => title), ['Email Riya', 'Buy groceries'])
  assert.equal(followUp.plan.tasks[1]?.dueDate, '2026-05-05')
  assert.equal(followUp.source.kind, 'deterministic')
})

test('clarifies an ambiguous planning request and accepts confirmation with task details', () => {
  const ambiguous = runIntelligencePipeline(request('Help me plan'))
  assert.equal(ambiguous.kind, 'clarification')
  if (ambiguous.kind !== 'clarification') return

  const proposal = runIntelligencePipeline({
    ...request('Yes, email Riya and buy groceries'),
    context: ambiguous.nextContext,
  })
  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return
  assert.deepEqual(proposal.plan.tasks.map(({ title }) => title), ['Email Riya', 'Buy groceries'])

  const cancelled = runIntelligencePipeline(request('No', 'confirm_plan_day'))
  assert.equal(cancelled.kind, 'cancelled')
})

test('extracts supplied dates and clock times without inventing unspecified times', () => {
  const result = runIntelligencePipeline(request('Plan my day: call the clinic at 4pm, submit the form by 16:30 on 2026-05-07'))
  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return

  assert.deepEqual(
    result.plan.tasks.map(({ title, dueDate, timeText, timeQualifier }) => ({ title, dueDate, timeText, timeQualifier })),
    [
      { title: 'Call the clinic', dueDate: undefined, timeText: '16:00', timeQualifier: 'at' },
      { title: 'Submit the form', dueDate: '2026-05-07', timeText: '16:30', timeQualifier: 'by' },
    ],
  )
})

test('parses the exact multi-sentence request into four dated tasks with an explicit 10 AM time', () => {
  const result = runIntelligencePipeline(
    request('Plan my day tomorrow. I need to study for two hours, complete my project and prepare for college. Remind me to submit my assignment at 10 AM.'),
    { now: new Date('2026-11-29T08:00:00') },
  )

  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return
  assert.deepEqual(
    result.plan.tasks.map(({ title, dueDate, timeText, timeNeedsClarification }) => ({
      title,
      dueDate,
      timeText,
      timeNeedsClarification,
    })),
    [
      { title: 'Study for two hours', dueDate: '2026-11-30', timeText: undefined, timeNeedsClarification: undefined },
      { title: 'Complete my project', dueDate: '2026-11-30', timeText: undefined, timeNeedsClarification: undefined },
      { title: 'Prepare for college', dueDate: '2026-11-30', timeText: undefined, timeNeedsClarification: undefined },
      { title: 'Submit my assignment', dueDate: '2026-11-30', timeText: '10:00', timeNeedsClarification: false },
    ],
  )
})

test('preserves spoken AM from transcript through approval, storage, and Everyday display', () => {
  const now = new Date(2026, 10, 29, 8)
  const transcript = 'Plan my day tomorrow. I need to study for two hours, complete my project and prepare for college. Remind me to submit my assignment at 10 AM.'
  const proposal = interpretVoiceTranscript(transcript, {}, now)

  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return
  const proposedTask = proposal.plan.tasks[3]
  assert.equal(proposedTask?.timeText, '10:00')
  assert.equal(proposedTask?.timeNeedsClarification, false)

  const values = new Map<string, string>()
  const storage: PlannerStorageAdapter = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
  }
  const approved = approveVoicePlan(
    proposal.plan,
    { tasks: [], executions: [] },
    (next) => writePlannerState(next, storage).error,
    now,
  )

  assert.equal(approved.result.status, 'succeeded')
  const restoredTask = readPlannerState(storage).data.tasks[3]
  assert.ok(restoredTask)
  assert.equal(restoredTask?.timeText, '10:00')
  assert.equal(restoredTask?.timeNeedsClarification, false)
  assert.equal(formatTaskSchedule(restoredTask, now, 'en-US'), 'Tomorrow · 10:00 AM')
  assert.equal(
    formatTaskSchedule(
      { dueDate: '2026-11-30', timeText: '10:00', timeNeedsClarification: true },
      now,
      'en-US',
    ),
    'Tomorrow · 10:00 (AM/PM not specified)',
  )
})

test('inherits a directive date while preserving explicit dates on individual tasks', () => {
  const result = runIntelligencePipeline(
    request('Plan my day tomorrow: call the clinic today, pay the electricity bill, collect the parcel on Friday.'),
    { now: new Date('2026-11-29T08:00:00') },
  )

  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return
  assert.deepEqual(result.plan.tasks.map(({ title, dueDate }) => ({ title, dueDate })), [
    { title: 'Call the clinic', dueDate: '2026-11-29' },
    { title: 'Pay the electricity bill', dueDate: '2026-11-30' },
    { title: 'Collect the parcel', dueDate: '2026-12-04' },
  ])
})

test('normalizes explicit AM and PM while retaining existing 24-hour time support', () => {
  const result = runIntelligencePipeline(
    request('Plan my day: call the clinic at 10 AM and submit the form by 8 PM'),
  )

  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return
  assert.deepEqual(result.plan.tasks.map(({ title, timeText, timeNeedsClarification }) => ({
    title,
    timeText,
    timeNeedsClarification,
  })), [
    { title: 'Call the clinic', timeText: '10:00', timeNeedsClarification: false },
    { title: 'Submit the form', timeText: '20:00', timeNeedsClarification: false },
  ])
})

test('asks for AM or PM when a 12-hour clock time is genuinely ambiguous', () => {
  const result = runIntelligencePipeline(
    request('Plan my day tomorrow: call the clinic at 10'),
    { now: new Date('2026-11-29T08:00:00') },
  )

  assert.equal(result.kind, 'clarification')
  if (result.kind === 'clarification') {
    assert.match(result.message, /morning or evening/)
    assert.match(result.message, /AM or PM/)
    assert.equal(result.nextContext.pendingClarification, 'plan_day_tasks')
  }
})

test('uses supplied relative due dates without leaving date words in the task title', () => {
  const result = runIntelligencePipeline(
    request('Plan my day: call the clinic by tomorrow'),
    { now: new Date('2026-11-29T08:00:00') },
  )
  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return

  assert.equal(result.plan.tasks[0]?.title, 'Call the clinic')
  assert.equal(result.plan.tasks[0]?.dueDate, '2026-11-30')
})

test('returns unsupported requests without creating a plan', () => {
  const result = runIntelligencePipeline(request('Tell me a joke'))
  assert.equal(result.kind, 'unsupported')
})

test('does not execute a task plan before explicit approval', () => {
  const proposal = runIntelligencePipeline(request('Plan my day: call the clinic'))
  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return

  const initial: PlannerState = { tasks: [], executions: [] }
  const denied = executeCreateTasks(proposal.action, false, initial, () => null)
  assert.equal(denied.result.status, 'denied')
  assert.equal(denied.state.tasks.length, 0)
})

test('persists approved tasks and execution result as one planner state', () => {
  const proposal = runIntelligencePipeline(request('Plan my day: call the clinic'))
  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return

  let persisted: PlannerState | undefined
  const executed = executeCreateTasks(
    proposal.action,
    true,
    { tasks: [], executions: [] },
    (next) => {
      persisted = next
      return null
    },
    new Date('2026-05-04T08:00:00.000Z'),
  )

  assert.equal(executed.result.status, 'succeeded')
  assert.equal(executed.state.tasks[0]?.title, 'Call the clinic')
  assert.equal(persisted?.executions.length, 1)
})

test('does not report a persisted success when storage rejects an approved plan', () => {
  const proposal = runIntelligencePipeline(request('Plan my day: call the clinic'))
  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return

  const initial: PlannerState = { tasks: [], executions: [] }
  const executed = executeCreateTasks(proposal.action, true, initial, () => 'Storage unavailable.')
  assert.equal(executed.result.status, 'failed')
  assert.equal(executed.state.tasks.length, 0)
})

test('creates and edits only explicitly supplied memory records', () => {
  const initial: MemoryRecord[] = []
  const created = upsertMemory(initial, '  Prefers quiet mornings  ', undefined, new Date('2026-05-04T08:00:00Z'))
  assert.equal(created.ok, true)
  if (!created.ok) return
  assert.equal(created.memories[0]?.content, 'Prefers quiet mornings')

  const id = created.memories[0]?.id
  assert.ok(id)
  const updated = upsertMemory(created.memories, 'Prefers quiet mornings and tea', id, new Date('2026-05-05T08:00:00Z'))
  assert.equal(updated.ok, true)
  if (!updated.ok) return
  assert.equal(updated.memories.length, 1)
  assert.equal(updated.memories[0]?.content, 'Prefers quiet mornings and tea')
})

test('validates explicit memory input and handles confirmed record removal', () => {
  assert.equal(upsertMemory([], '  ').ok, false)
  const created = upsertMemory([], 'A detail I chose to save')
  assert.equal(created.ok, true)
  if (!created.ok) return

  const memory = created.memories[0]
  assert.ok(memory)
  if (!memory) return
  const removed = removeMemory(created.memories, memory.id)
  assert.equal(removed.ok, true)
  if (removed.ok) assert.equal(removed.memories.length, 0)
})

test('selects the local-time greeting at every period boundary', () => {
  const at = (hour: number, minute = 0) => new Date(2026, 4, 4, hour, minute)

  assert.equal(getGreetingForDate(at(4, 59)).title, 'A quiet moment')
  assert.equal(getGreetingForDate(at(5)).title, 'Good morning')
  assert.equal(getGreetingForDate(at(11, 59)).title, 'Good morning')
  assert.equal(getGreetingForDate(at(12)).title, 'Good afternoon')
  assert.equal(getGreetingForDate(at(16, 59)).title, 'Good afternoon')
  assert.equal(getGreetingForDate(at(17)).title, 'Good evening')
  assert.equal(getGreetingForDate(at(20, 59)).title, 'Good evening')
  assert.equal(getGreetingForDate(at(21)).title, 'A quiet moment')
  assert.equal(getGreetingForDate(at(23, 59)).title, 'A quiet moment')
  assert.equal(getGreetingForDate(at(0)).title, 'A quiet moment')
  assert.equal(getGreetingForDate(at(4)).title, 'A quiet moment')
})

test('formats due dates and clock times in the selected local conventions', () => {
  const today = new Date(2026, 4, 4, 8)

  assert.equal(formatLocalDate('2026-05-04', today, 'en-US'), 'Today')
  assert.equal(formatLocalDate('2026-05-05', today, 'en-US'), 'Tomorrow')
  assert.equal(formatLocalDate('2026-05-03', today, 'en-US'), 'Yesterday')
  assert.equal(formatLocalDate('invalid', today, 'en-US'), 'invalid')
  assert.equal(formatLocalTime('16:30', 'en-US'), '4:30 PM')
  assert.equal(formatLocalTime('16:30', 'en-GB'), '16:30')
  assert.equal(formatLocalTime('4:30 PM', 'en-GB'), '16:30')
  assert.equal(formatLocalTime('4:30', 'en-US'), '4:30')
  assert.equal(isAmbiguousLocalTime('4:30'), true)
  assert.equal(isAmbiguousLocalTime('16:30'), false)
})

test('refreshes greeting at a boundary and updates date at local midnight', () => {
  const clock = fakeClockRuntime(new Date(2026, 4, 4, 20, 59, 59, 500))
  const changes: LocalClockSnapshot[] = []
  const stop = watchLocalClock((snapshot) => changes.push(snapshot), clock.runtime)

  assert.equal(changes.length, 0)
  assert.equal(clock.nextDelay(), 501)

  clock.setNow(new Date(2026, 4, 4, 21))
  clock.runNextTimer()
  assert.equal(changes.at(-1)?.greetingPeriod, 'late-night')

  clock.setNow(new Date(2026, 4, 5, 0))
  clock.runNextTimer()
  assert.equal(changes.at(-1)?.localDate, '2026-05-05')

  stop()
  assert.equal(clock.pendingTimers(), 0)
  assert.equal(clock.hasResumeListener(), false)
})

test('resynchronizes on resume and detects timezone and clock-preference changes', () => {
  const clock = fakeClockRuntime(new Date(2026, 4, 4, 11, 30))
  const changes: LocalClockSnapshot[] = []
  const stop = watchLocalClock((snapshot) => changes.push(snapshot), clock.runtime)

  clock.setNow(new Date(2026, 4, 4, 12))
  clock.setTimeZone('Europe/London')
  clock.setLocale('en-GB')
  clock.setHourCycle('h23')
  clock.resume()

  assert.equal(changes.length, 1)
  assert.equal(changes[0]?.greetingPeriod, 'afternoon')
  assert.equal(changes[0]?.timeZone, 'Europe/London')
  assert.equal(changes[0]?.locale, 'en-GB')
  assert.equal(changes[0]?.hourCycle, 'h23')

  stop()
  clock.resume()
  assert.equal(changes.length, 1)
})

test('clock snapshots track local timezone and align checks to the next minute', () => {
  const now = new Date(2026, 4, 4, 8, 15, 30, 250)
  const snapshot = createLocalClockSnapshot(now, 'Asia/Tokyo', 'en-GB', 'h23')

  assert.equal(snapshot.localDate, '2026-05-04')
  assert.equal(snapshot.timeZone, 'Asia/Tokyo')
  assert.equal(millisecondsUntilNextMinute(now), 29_751)
})

test('submits a dictated Indian everyday task list through the deterministic planner for review', () => {
  const transcript = 'Plan my day: call the clinic at 4 pm, pay the electricity bill by tomorrow, pick up groceries'
  const result = interpretVoiceTranscript(transcript, {}, new Date('2026-11-29T08:00:00'))

  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return
  assert.equal(result.source.kind, 'deterministic')
  assert.deepEqual(result.plan.tasks.map(({ title, dueDate, timeText }) => ({ title, dueDate, timeText })), [
    { title: 'Call the clinic', dueDate: undefined, timeText: '16:00' },
    { title: 'Pay the electricity bill', dueDate: '2026-11-30', timeText: undefined },
    { title: 'Pick up groceries', dueDate: undefined, timeText: undefined },
  ])
  assert.equal(voiceActionStatusForResult(transcript, result).phase, 'awaiting-approval')
})

test('turns an explicit reminder request into a reviewable task note without claiming to notify', () => {
  const result = interpretVoiceTranscript(
    'Remind me to pay the electricity bill tomorrow',
    {},
    new Date('2026-11-29T08:00:00'),
  )

  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return
  assert.equal(result.plan.interpretation, 'Prepare reminder notes')
  assert.deepEqual(result.plan.tasks.map(({ title, dueDate }) => ({ title, dueDate })), [
    { title: 'Pay the electricity bill', dueDate: '2026-11-30' },
  ])
})

test('keeps clarification in the existing pipeline context until a usable transcript arrives', () => {
  const first = interpretVoiceTranscript('Plan my day', {}, new Date('2026-11-29T08:00:00'))
  assert.equal(first.kind, 'clarification')
  if (first.kind !== 'clarification') return
  assert.equal(voiceActionStatusForResult('Plan my day', first).phase, 'clarification')

  const followUp = interpretVoiceTranscript(
    'Call the clinic and pay the electricity bill tomorrow',
    first.nextContext,
    new Date('2026-11-29T08:00:00'),
  )
  assert.equal(followUp.kind, 'proposal')
})

test('does not execute a proposed voice action until explicit approval and persists it', () => {
  const proposal = interpretVoiceTranscript('Plan my day: call the clinic', {}, new Date('2026-11-29T08:00:00'))
  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return

  const values = new Map<string, string>()
  const storage: PlannerStorageAdapter = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
  }
  const empty: PlannerState = { tasks: [], executions: [] }
  const saved = writePlannerState(empty, storage)
  assert.equal(saved.ok, true)
  assert.equal(readPlannerState(storage).data.tasks.length, 0)

  const execution = approveVoicePlan(
    proposal.plan,
    empty,
    (next) => writePlannerState(next, storage).error,
    new Date('2026-11-29T08:01:00'),
  )
  assert.equal(execution.result.status, 'succeeded')
  assert.equal(voiceActionStatusForApproval('Plan my day: call the clinic', execution.result).phase, 'approved')
  assert.deepEqual(readPlannerState(storage).data.tasks.map(({ title }) => title), ['Call the clinic'])
})

test('surfaces unsupported voice requests without creating a proposal', () => {
  const transcript = 'Tell me a joke'
  const result = interpretVoiceTranscript(transcript, {})
  assert.equal(result.kind, 'unsupported')
  assert.equal(voiceActionStatusForResult(transcript, result).phase, 'unsupported')
  if (result.kind === 'unsupported') assert.match(result.message, /plan tasks or save a reminder note/)
})

test('rejects duplicate transcript submissions until the user edits or starts a new draft', () => {
  const gate = createVoiceSubmissionGate()
  assert.equal(gate.claim(), true)
  assert.equal(gate.claim(), false)
  gate.reset()
  assert.equal(gate.claim(), true)
})

test('reports persistence failure and leaves the proposed action unsaved', () => {
  const proposal = interpretVoiceTranscript('Plan my day: call the clinic', {}, new Date('2026-11-29T08:00:00'))
  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return

  const storage: PlannerStorageAdapter = {
    getItem: () => null,
    setItem: () => { throw new Error('Storage quota reached.') },
  }
  const execution = approveVoicePlan(
    proposal.plan,
    { tasks: [], executions: [] },
    (next) => writePlannerState(next, storage).error,
    new Date('2026-11-29T08:01:00'),
  )
  assert.equal(execution.result.status, 'failed')
  assert.equal(execution.state.tasks.length, 0)
  assert.equal(voiceActionStatusForApproval('Plan my day: call the clinic', execution.result).phase, 'failure')
  assert.equal(readPlannerState(storage).data.tasks.length, 0)
})

test('creates an unambiguous local native reminder after a task is saved', () => {
  const task = nativeReminderTestTask('10 AM', false)
  const schedule = createReminderScheduleInput(task)

  assert.equal(schedule.reason, null)
  assert.ok(schedule.input)
  assert.match(String(schedule.input.timestamp), /T10:00:00[+-]\d{2}:\d{2}$/)
  assert.equal(schedule.input.timeZone, Intl.DateTimeFormat().resolvedOptions().timeZone)
})

test('extracts relative reminders into one task with an absolute device timestamp', () => {
  const now = new Date('2026-05-04T08:00:30.250Z')
  const result = interpretVoiceTranscript('Remind me in 2 minutes to drink water.', {}, now)

  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return
  assert.equal(result.plan.interpretation, 'Prepare reminder notes')
  assert.equal(result.plan.tasks.length, 1)
  assert.equal(result.plan.tasks[0]?.title, 'Drink water')
  assert.equal(result.plan.tasks[0]?.triggerAtMillis, now.getTime() + 2 * 60_000)
  assert.equal(result.plan.tasks[0]?.timeNeedsClarification, false)
})

test('relative reminder extraction supports hours and days and rejects invalid durations', () => {
  const now = new Date('2026-05-04T08:00:00.000Z')
  for (const [requestText, duration] of [
    ['Remind me in 3 hours to call home.', 3 * 60 * 60_000],
    ['Remind me in 2 days to water plants.', 2 * 24 * 60 * 60_000],
  ] as const) {
    const result = interpretVoiceTranscript(requestText, {}, now)
    assert.equal(result.kind, 'proposal')
    if (result.kind === 'proposal') assert.equal(result.plan.tasks[0]?.triggerAtMillis, now.getTime() + duration)
  }

  for (const requestText of [
    'Remind me in 0 minutes to drink water.',
    'Remind me in -2 hours to drink water.',
    'Remind me in 2 seconds to drink water.',
  ]) {
    const result = interpretVoiceTranscript(requestText, {}, now)
    assert.equal(result.kind, 'invalid')
    if (result.kind === 'invalid') assert.match(result.message, /future|minutes, hours or days/i)
  }
})

test('floating assistant planning shortcuts reuse the existing reviewable task workflow', () => {
  const now = new Date('2026-05-04T08:00:00.000Z')
  const budget = interpretVoiceTranscript('Help me plan my day: review my budget.', {}, now)
  const appointments = interpretVoiceTranscript('Help me plan my day: prepare for my appointments.', {}, now)

  assert.equal(budget.kind, 'proposal')
  if (budget.kind === 'proposal') assert.equal(budget.plan.tasks[0]?.title, 'Review my budget')
  assert.equal(appointments.kind, 'proposal')
  if (appointments.kind === 'proposal') {
    assert.equal(appointments.plan.tasks[0]?.title, 'Prepare for my appointments')
  }
})

test('relative reminder timestamp survives explicit approval and native timestamp conversion', () => {
  const now = new Date('2026-05-04T08:00:30.250Z')
  const proposal = interpretVoiceTranscript('Remind me in 2 minutes to drink water.', {}, now)
  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return

  let persistCalls = 0
  const denied = executeCreateTasks(proposal.action, false, { tasks: [], executions: [] }, () => {
    persistCalls += 1
    return null
  }, now)
  assert.equal(denied.result.status, 'denied')
  assert.equal(denied.state.tasks.length, 0)
  assert.equal(persistCalls, 0)

  const approved = approveVoicePlan(
    proposal.plan,
    { tasks: [], executions: [] },
    () => {
      persistCalls += 1
      return null
    },
    now,
  )
  assert.equal(approved.result.status, 'succeeded')
  assert.equal(persistCalls, 1)
  assert.equal(approved.state.tasks[0]?.triggerAtMillis, now.getTime() + 120_000)

  const schedule = createReminderScheduleInput(approved.state.tasks[0]!, now.getTime())
  assert.equal(schedule.reason, null)
  assert.equal(Date.parse(String(schedule.input?.timestamp)), now.getTime() + 120_000)
})

test('dispatches approved relative reminders through the native WebView bridge', async () => {
  const now = new Date(Date.now() + 1_000)
  const proposal = interpretVoiceTranscript('Remind me in 2 minutes to drink water.', {}, now)
  assert.equal(proposal.kind, 'proposal')
  if (proposal.kind !== 'proposal') return
  const approved = approveVoicePlan(proposal.plan, { tasks: [], executions: [] }, () => null, now)
  const task = approved.state.tasks[0]
  assert.ok(task)

  let sentMessage: Record<string, unknown> | undefined
  const bridge = {
    onmessage: null as ((event: { data: string }) => void) | null,
    postMessage(raw: string) {
      sentMessage = JSON.parse(raw) as Record<string, unknown>
      bridge.onmessage?.({ data: JSON.stringify({ requestId: sentMessage.requestId, ok: true }) })
    },
  }
  const previousWindow = typeof window === 'undefined' ? undefined : window
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      ShivoraBridge: bridge,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    },
  })

  try {
    const result = await scheduleNativeReminder(task)
    assert.equal(result.available, true)
    assert.equal(result.ok, true)
    assert.equal(sentMessage?.operation, 'schedule')
    assert.equal(sentMessage?.id, task.id)
    assert.equal(sentMessage?.title, 'Drink water')
    assert.equal(Date.parse(String(sentMessage?.timestamp)), task.triggerAtMillis)
  } finally {
    if (previousWindow) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow })
    } else {
      Reflect.deleteProperty(globalThis, 'window')
    }
  }
})

test('relative reminders that expire before scheduling are rejected', () => {
  const task = {
    ...nativeReminderTestTask('10 AM', false),
    triggerAtMillis: Date.parse('2026-05-04T08:02:00.000Z'),
  }
  const result = createReminderScheduleInput(task, Date.parse('2026-05-04T08:02:00.001Z'))
  assert.equal(result.input, null)
  assert.match(result.reason ?? '', /time has passed/i)
})

test('refuses to schedule times whose meridiem is unresolved', () => {
  const schedule = createReminderScheduleInput(nativeReminderTestTask('10:00', true))

  assert.equal(schedule.input, null)
  assert.match(schedule.reason ?? '', /Confirm AM or PM/)
})

test('browser-only mode reports reminders as unavailable without a fake schedule', async () => {
  assert.equal(isNativeReminderBridgeAvailable(), false)
  assert.deepEqual(await listNativeReminders(), {
    available: false,
    reminders: [],
    notificationPermission: null,
    exactAlarmPermission: null,
  })
  const schedule = await scheduleNativeReminder(nativeReminderTestTask('10 AM', false))
  assert.equal(schedule.available, false)
  assert.equal(schedule.ok, false)
  assert.match(schedule.error ?? '', /available in the Android app/i)
})

function nativeReminderTestTask(timeText: string, timeNeedsClarification: boolean): TaskRecord {
  const date = new Date()
  date.setDate(date.getDate() + 2)
  date.setHours(10, 0, 0, 0)
  return {
    id: 'native-reminder-test',
    planId: 'native-reminder-plan',
    title: 'Call home',
    dueDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
    timeText,
    timeQualifier: 'at',
    timeNeedsClarification,
    status: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
}
