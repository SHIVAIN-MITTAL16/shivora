import { createId } from './plan.ts'
import type {
  Action,
  CreateTasksAction,
  DayPlan,
  ExecutionResult,
  PlannerState,
  TaskRecord,
} from './types.ts'

export interface ConfirmationDecision {
  allowed: boolean
  requiresConfirmation: boolean
  reason?: string
}

export function checkConfirmation(action: Action, approved: boolean): ConfirmationDecision {
  if (action.type === 'create_tasks') {
    return approved
      ? { allowed: true, requiresConfirmation: true }
      : {
          allowed: false,
          requiresConfirmation: true,
          reason: 'The plan must be explicitly approved before tasks are saved.',
        }
  }

  if (action.type === 'delete_task' || action.type === 'delete_memory') {
    return approved
      ? { allowed: true, requiresConfirmation: true }
      : {
          allowed: false,
          requiresConfirmation: true,
          reason: 'Deletion requires explicit confirmation.',
        }
  }

  return { allowed: approved, requiresConfirmation: false }
}

export function actionForPlan(plan: DayPlan): CreateTasksAction {
  return { type: 'create_tasks', planId: plan.id, tasks: plan.tasks }
}

export function executeCreateTasks(
  action: CreateTasksAction,
  approved: boolean,
  current: PlannerState,
  persist: (next: PlannerState) => string | null,
  now = new Date(),
): { result: ExecutionResult; state: PlannerState } {
  const timestamp = now.toISOString()
  const decision = checkConfirmation(action, approved)
  if (!decision.allowed) {
    return {
      state: current,
      result: {
        id: createId('execution'),
        actionType: action.type,
        status: 'denied',
        approved,
        timestamp,
        recordIds: [],
        error: decision.reason,
      },
    }
  }

  if (
    !action.planId.trim()
    || action.tasks.length === 0
    || action.tasks.some((task) => !task.title.trim() || task.title.length > 160)
  ) {
    return {
      state: current,
      result: {
        id: createId('execution'),
        actionType: action.type,
        status: 'failed',
        approved,
        timestamp,
        recordIds: [],
        error: 'The proposed task list is invalid and was not saved.',
      },
    }
  }

  const created: TaskRecord[] = action.tasks.map((task) => ({
    id: task.id,
    planId: action.planId,
    title: task.title.trim(),
    dueDate: task.dueDate,
    timeText: task.timeText,
    timeQualifier: task.timeQualifier,
    timeNeedsClarification: task.timeNeedsClarification,
    triggerAtMillis: task.triggerAtMillis,
    recurrence: task.recurrence,
    status: 'pending',
    createdAt: timestamp,
    updatedAt: timestamp,
  }))
  const result: ExecutionResult = {
    id: createId('execution'),
    actionType: action.type,
    status: 'succeeded',
    approved,
    timestamp,
    recordIds: created.map(({ id }) => id),
  }
  const next: PlannerState = {
    tasks: [...current.tasks, ...created],
    executions: [...current.executions, result],
  }
  const error = persist(next)

  if (error) {
    return {
      state: current,
      result: { ...result, status: 'failed', recordIds: [], error },
    }
  }

  return { result, state: next }
}
