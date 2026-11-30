import type { RetrievedContext, TemporaryConversationContext } from './types.ts'

export function retrieveContext(context: TemporaryConversationContext): RetrievedContext {
  if (context.pendingClarification === 'confirm_plan_day') {
    return { pendingClarification: 'confirm_plan_day' }
  }

  if (context.pendingClarification === 'plan_day_tasks') {
    return { pendingClarification: 'plan_day_tasks' }
  }

  return {}
}
