import type { IntentClassification, IntelligenceProvider, RetrievedContext } from './types.ts'

const planWords = /\b(plan|organize|organise|schedule|arrange)\b/i
const dayWords = /\b(my day|today|tomorrow|day)\b/i
const affirmativeStart = /^(?:yes|yeah|yep|sure|okay|ok)(?=$|[\s,:;.!?-])/i
const negative = /^(?:no|nope|not now|cancel|never mind)[.! ]*$/i
const cancellation = /^(?:cancel|never mind|forget it|stop planning)[.! ]*$/i
const reminderRequest = /^\s*(?:remind me(?:\s+in\s+.+?)?\s+to|(?:set|create|add)\s+(?:up\s+)?(?:a\s+)?reminder to)\b/i

export function isReminderRequest(input: string): boolean {
  return reminderRequest.test(input)
}

export function classifyIntent(input: string, context: RetrievedContext): IntentClassification {
  if (cancellation.test(input.trim())) {
    return { kind: 'cancelled' }
  }

  if (context.pendingClarification === 'plan_day_tasks') {
    return { kind: 'plan_day' }
  }

  if (context.pendingClarification === 'confirm_plan_day') {
    if (affirmativeStart.test(input.trim())) return { kind: 'plan_day' }
    if (negative.test(input.trim())) return { kind: 'cancelled' }
  }

  if (planWords.test(input) && dayWords.test(input)) {
    return { kind: 'plan_day' }
  }

  if (isReminderRequest(input)) {
    return { kind: 'plan_day' }
  }

  if (/\bwhat should i do (?:today|tomorrow)\b/i.test(input)) {
    return { kind: 'plan_day' }
  }

  if (planWords.test(input)) {
    return { kind: 'confirm_plan_day' }
  }

  return { kind: 'unsupported' }
}

export const deterministicProvider: IntelligenceProvider = {
  source: { kind: 'deterministic', provider: 'shivora-local' },
  classify(input, context) {
    return classifyIntent(input, context)
  },
}
