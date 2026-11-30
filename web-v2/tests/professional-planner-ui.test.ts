import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('professional planner is a single conversational composer with explicit approval and no sample values', async () => {
  const source = await readFile(new URL('../src/components/ProfessionalPlanner.tsx', import.meta.url), 'utf8')
  assert.match(source, /textarea id="professional-finance-input"/)
  assert.match(source, /Approve and save/)
  assert.match(source, /Nothing is saved until you approve/)
  assert.match(source, /keyboard mic to dictate with Wispr Flow/)
  assert.doesNotMatch(source, /65,000|15,000|6,000/)
})

test('Budget entry points route to the shared professional planner workflow', async () => {
  const source = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(source, /action\.label === 'Budget' \? onProfessionalPlanner\(\)/)
  assert.match(source, /action === 'Budget' \|\| action === 'Professional Planner'/)
  assert.match(source, /<ProfessionalPlanner/)
})

test('bill reminder action uses the existing native reminder bridge', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const component = await readFile(new URL('../src/components/ProfessionalPlanner.tsx', import.meta.url), 'utf8')
  assert.match(app, /scheduleNativeReminder\(task\)/)
  assert.match(app, /runNativeReminderCommand\(task\.id/)
  assert.match(component, /Set Android reminder/)
  assert.match(component, /await onScheduleReminder\(action\.reminder\)/)
})
