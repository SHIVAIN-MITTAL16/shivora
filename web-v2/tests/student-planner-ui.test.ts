import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const component = readFileSync(new URL('../src/components/StudentPlanner.tsx', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')

test('planner has one conversational dictation input and automatically uses extracted details', () => {
  assert.match(component, /<textarea id="student-conversation-input"[\s\S]*onChange=\{\(event\) => setInput\(event\.target\.value\)\}/)
  assert.match(component, /understandStudentPlannerConversation\(messages, input\)/)
  assert.match(component, /if \(!understanding\.plan\) return/)
  assert.match(component, /setDraft\(understanding\.plan\)/)
  assert.match(component, /Tap the keyboard mic to dictate with Wispr Flow\./)
  assert.doesNotMatch(component, /student-fields-grid|Fill fields from these notes|Available study hours per day/)
})

test('mobile planner keeps its save action clear of navigation and hides the dock while typing', () => {
  assert.match(styles, /\.planner-keyboard-open \.floating-dock\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none/s)
  assert.match(styles, /\.app-shell \.student-planner-screen\s*\{[^}]*padding-bottom:\s*calc\(126px/s)
  assert.match(styles, /@media \(max-width:\s*520px\)/)
  assert.match(styles, /@media \(max-width:\s*370px\)/)
  assert.doesNotMatch(styles, /\.student-result-heading[^}]*position:\s*sticky/s)
})
