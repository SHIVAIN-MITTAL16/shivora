import type { ExtractedTask } from './types.ts'

export interface Clarification {
  message: string
  pendingClarification: 'confirm_plan_day' | 'plan_day_tasks'
}

export function detectClarification(
  tasks: ExtractedTask[],
): Clarification | null {
  const longTask = tasks.find((task) => task.title.length > 160)
  if (longTask) {
    return {
      message: 'Shorten the task name to 160 characters.',
      pendingClarification: 'plan_day_tasks',
    }
  }

  const ambiguousTimeTask = tasks.find((task) => task.timeNeedsClarification)
  if (ambiguousTimeTask) {
    return {
      message: `Should “${ambiguousTimeTask.title}” be morning or evening? Please specify AM or PM. Nothing is saved yet.`,
      pendingClarification: 'plan_day_tasks',
    }
  }

  if (tasks.length > 0) return null

  return {
    message: 'What tasks should I include?',
    pendingClarification: 'plan_day_tasks',
  }
}

export function confirmPlanDayClarification(): Clarification {
  return {
    message: 'I can help plan your day. What would you like to include?',
    pendingClarification: 'confirm_plan_day',
  }
}
