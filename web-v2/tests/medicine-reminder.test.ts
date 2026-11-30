import test from 'node:test'
import assert from 'node:assert/strict'
import { understandMedicineReminder } from '../src/intelligence/medicine-reminder.ts'
import { runIntelligencePipeline } from '../src/intelligence/pipeline.ts'
import { createReminderScheduleInput } from '../src/lib/native-reminders.ts'

const now = new Date(2026, 10, 30, 10, 0)

test('daily prescribed-medicine request extracts only user-provided title and time', () => {
  const understood = understandMedicineReminder([], 'Remind me to take my prescribed medicine at 8 PM every day.', now)
  assert.equal(understood.question, null)
  assert.equal(understood.proposal?.title, 'Take my prescribed medicine')
  assert.equal(understood.proposal?.timeText, '8:00 PM')
  assert.equal(understood.proposal?.recurrence, 'daily')
  assert.equal(understood.proposal?.dueDate, '2026-11-30')
})

test('asks only for missing time then recurrence while preserving the request', () => {
  const first = understandMedicineReminder([], 'Remind me to take my prescribed medicine.', now)
  assert.equal(first.question, 'What exact time should I use?')
  const second = understandMedicineReminder(['Remind me to take my prescribed medicine.', '8 PM'], '', now)
  assert.equal(second.question, 'Should this repeat every day or be a one-time reminder?')
  const final = understandMedicineReminder(['Remind me to take my prescribed medicine.', '8 PM', 'Every day'], '', now)
  assert.equal(final.proposal?.title, 'Take my prescribed medicine')
  assert.equal(final.proposal?.recurrence, 'daily')
})

test('does not guess AM/PM and accepts explicit one-time recurrence', () => {
  const ambiguous = understandMedicineReminder([], 'Remind me to take medicine at 8 every day.', now)
  assert.match(ambiguous.question ?? '', /AM or PM/)
  const once = understandMedicineReminder([], 'Remind me to take prescribed medicine at 8 PM once.', now)
  assert.equal(once.proposal?.recurrence, 'once')
  assert.equal(once.proposal?.dueDate, '2026-11-30')
})

test('daily recurrence and title survive proposal, approval data and native bridge input', () => {
  const result = runIntelligencePipeline({ requestId: 'medicine-test', text: 'Remind me to take my prescribed medicine at 8:00 PM every day.', receivedAt: now.toISOString(), context: {} }, { now })
  assert.equal(result.kind, 'proposal')
  if (result.kind !== 'proposal') return
  const task = result.plan.tasks[0]!
  assert.equal(task.title, 'Take my prescribed medicine')
  assert.equal(task.recurrence, 'daily')
  assert.equal(task.timeText, '20:00')
  assert.equal(task.dueDate, '2026-11-30')
  const bridge = createReminderScheduleInput(task, now.getTime())
  assert.equal(bridge.input?.recurrence, 'daily')
  assert.equal(bridge.input?.title, 'Take my prescribed medicine')
})

test('medicine reminder entry remains inside Everyday and preserves existing navigation tabs', async () => {
  const app = await (await import('node:fs/promises')).readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /function MedicineReminderEntry/)
  assert.match(app, /Medicine reminder/)
  assert.match(app, /<MedicineReminderEntry pending=/)
  assert.match(app, /inputId="medicine-reminder-input"/)
  assert.match(app, /onSubmitMessage=\{\(value\) => \{/)
  assert.match(app, /type Tab = 'Home' \| 'Talk' \| 'Everyday'/)
  assert.doesNotMatch(app, /'Medicine Reminder' as Tab/)
})
