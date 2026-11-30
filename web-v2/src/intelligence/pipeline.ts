import { confirmPlanDayClarification, detectClarification } from './clarification.ts'
import { isReminderRequest } from './classify.ts'
import { retrieveContext } from './context.ts'
import { extractRelativeReminderTime, extractTaskDetails } from './extract.ts'
import { normalizeInput } from './normalize.ts'
import { generatePlan } from './plan.ts'
import { localDeterministicProvider } from './provider.ts'
import type {
  CreateTasksAction,
  IntelligenceProvider,
  PipelineRequest,
  PipelineResult,
  TemporaryConversationContext,
} from './types.ts'

export interface PipelineOptions {
  provider?: IntelligenceProvider
  now?: Date
}

export function runIntelligencePipeline(
  request: PipelineRequest,
  options: PipelineOptions = {},
): PipelineResult {
  const normalized = normalizeInput(request.text)
  if ('message' in normalized) return { kind: 'invalid', message: normalized.message }

  const provider = options.provider ?? localDeterministicProvider
  const now = options.now ?? new Date()
  const context = retrieveContext(request.context)
  const classification = provider.classify(normalized.value, context)
  const source = provider.source

  if (classification.kind === 'cancelled') {
    return {
      kind: 'cancelled',
      source,
      message: 'Day planning was cancelled. No tasks were saved.',
      nextContext: {},
    }
  }

  if (classification.kind === 'unsupported') {
    return {
      kind: 'unsupported',
      intent: 'unsupported',
      source,
      message: 'I can help plan tasks or save a reminder note. Try describing your day.',
      nextContext: {},
    }
  }

  if (classification.kind === 'confirm_plan_day') {
    const clarification = confirmPlanDayClarification()
    const nextContext: TemporaryConversationContext = {
      pendingClarification: clarification.pendingClarification,
    }
    return {
      kind: 'clarification',
      intent: 'plan_day',
      source,
      message: clarification.message,
      nextContext,
    }
  }

  if (
    context.pendingClarification === 'confirm_plan_day'
    && /^(?:yes|yeah|yep|sure|okay|ok|please do)[.! ]*$/i.test(normalized.value)
  ) {
    return {
      kind: 'clarification',
      intent: 'plan_day',
      source,
      message: 'What tasks should I include?',
      nextContext: { pendingClarification: 'plan_day_tasks' },
    }
  }

  const taskInput = context.pendingClarification === 'confirm_plan_day'
    ? normalized.value.replace(/^(?:yes|yeah|yep|sure|okay|ok)[\s,:;.!?-]*/i, '')
    : normalized.value
  const relativeReminder = extractRelativeReminderTime(taskInput, now)
  if (relativeReminder && 'error' in relativeReminder) {
    return { kind: 'invalid', message: relativeReminder.error }
  }
  const tasks = extractTaskDetails(
    taskInput,
    now,
    relativeReminder?.triggerAtMillis,
  )
  const clarification = detectClarification(tasks)
  if (clarification) {
    return {
      kind: 'clarification',
      intent: 'plan_day',
      source,
      message: clarification.message,
      nextContext: { pendingClarification: clarification.pendingClarification },
    }
  }

  const createdAt = Number.isNaN(Date.parse(request.receivedAt))
    ? now.toISOString()
    : request.receivedAt
  const plan = {
    ...generatePlan(tasks, source, createdAt),
    interpretation: isReminderRequest(normalized.value) ? 'Prepare reminder notes' : 'Plan my day',
  }
  const action: CreateTasksAction = {
    type: 'create_tasks',
    planId: plan.id,
    tasks: plan.tasks,
  }

  return { kind: 'proposal', intent: 'plan_day', source, plan, action }
}
