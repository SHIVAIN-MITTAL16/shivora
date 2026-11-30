import type { DayPlan, ExtractedTask, InferenceSource, PlanTask } from './types.ts'

let fallbackId = 0

export function createId(prefix: string): string {
  if (globalThis.crypto?.randomUUID) return `${prefix}-${globalThis.crypto.randomUUID()}`
  fallbackId += 1
  return `${prefix}-${Date.now().toString(36)}-${fallbackId.toString(36)}`
}

export function generatePlan(
  tasks: ExtractedTask[],
  source: InferenceSource,
  createdAt: string,
): DayPlan {
  const planTasks: PlanTask[] = tasks.map((task) => ({
    ...task,
    id: createId('task'),
  }))

  return {
    id: createId('plan'),
    intent: 'plan_day',
    interpretation: 'Plan my day',
    summary: `${planTasks.length} ${planTasks.length === 1 ? 'task' : 'tasks'} from the details you provided.`,
    tasks: planTasks,
    source,
    createdAt,
    requiresConfirmation: true,
  }
}
