import type { ExecutionResult, MemoryRecord, PlannerState, TaskRecord } from './types.ts'

const PLANNER_STORAGE_KEY = 'shivora:planner:v1'
const MEMORY_STORAGE_KEY = 'shivora:memories:v1'

export interface StorageLoad<T> {
  data: T
  error: string | null
  ready: boolean
}

export interface StorageWrite {
  ok: boolean
  error: string | null
}

export type PlannerStorageAdapter = Pick<Storage, 'getItem' | 'setItem'>

const emptyPlannerState: PlannerState = { tasks: [], executions: [] }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown, maximum = 200): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maximum
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return false
  const localDate = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`
  return localDate === value
}

function isTaskRecord(value: unknown): value is TaskRecord {
  if (!isRecord(value)) return false
  return isNonEmptyString(value.id)
    && isNonEmptyString(value.planId)
    && isNonEmptyString(value.title, 160)
    && (value.dueDate === undefined || isValidDate(value.dueDate))
    && (value.timeText === undefined || isNonEmptyString(value.timeText, 40))
    && (value.timeQualifier === undefined || ['at', 'by', 'around'].includes(String(value.timeQualifier)))
    && (value.timeNeedsClarification === undefined || typeof value.timeNeedsClarification === 'boolean')
    && (value.triggerAtMillis === undefined || (typeof value.triggerAtMillis === 'number' && Number.isSafeInteger(value.triggerAtMillis) && value.triggerAtMillis > 0))
    && (value.recurrence === undefined || value.recurrence === 'daily')
    && (value.status === 'pending' || value.status === 'completed')
    && isNonEmptyString(value.createdAt, 40)
    && isNonEmptyString(value.updatedAt, 40)
}

function isExecutionResult(value: unknown): value is ExecutionResult {
  if (!isRecord(value)) return false
  const actionTypes = [
    'create_tasks',
    'update_task',
    'complete_task',
    'delete_task',
    'save_memory',
    'update_memory',
    'delete_memory',
  ]
  return isNonEmptyString(value.id)
    && actionTypes.includes(String(value.actionType))
    && ['succeeded', 'denied', 'failed'].includes(String(value.status))
    && typeof value.approved === 'boolean'
    && isNonEmptyString(value.timestamp, 40)
    && Array.isArray(value.recordIds)
    && value.recordIds.every((id) => isNonEmptyString(id))
    && (value.error === undefined || isNonEmptyString(value.error, 240))
}

function isPlannerState(value: unknown): value is PlannerState {
  return isRecord(value)
    && Array.isArray(value.tasks)
    && value.tasks.every(isTaskRecord)
    && Array.isArray(value.executions)
    && value.executions.every(isExecutionResult)
}

function isMemoryRecord(value: unknown): value is MemoryRecord {
  if (!isRecord(value)) return false
  return isNonEmptyString(value.id)
    && isNonEmptyString(value.content, 500)
    && isNonEmptyString(value.createdAt, 40)
    && isNonEmptyString(value.updatedAt, 40)
}

function isMemoryCollection(value: unknown): value is MemoryRecord[] {
  return Array.isArray(value) && value.every(isMemoryRecord)
}

export function readPlannerState(storage: PlannerStorageAdapter = localStorage): StorageLoad<PlannerState> {
  let raw: string | null
  try {
    raw = storage.getItem(PLANNER_STORAGE_KEY)
  } catch {
    return {
      data: emptyPlannerState,
      error: 'Browser storage is unavailable. Approved plans cannot be restored on this device.',
      ready: false,
    }
  }

  if (raw === null) return { data: emptyPlannerState, error: null, ready: true }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isPlannerState(parsed)) {
      return {
        data: emptyPlannerState,
        error: 'Saved task data could not be validated. It has not been overwritten.',
        ready: false,
      }
    }
    return { data: parsed, error: null, ready: true }
  } catch {
    return {
      data: emptyPlannerState,
      error: 'Saved task data could not be read. It has not been overwritten.',
      ready: false,
    }
  }
}

export function readMemories(): StorageLoad<MemoryRecord[]> {
  let raw: string | null
  try {
    raw = localStorage.getItem(MEMORY_STORAGE_KEY)
  } catch {
    return {
      data: [],
      error: 'Browser storage is unavailable. Saved memories cannot be restored on this device.',
      ready: false,
    }
  }

  if (raw === null) return { data: [], error: null, ready: true }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isMemoryCollection(parsed)) {
      return {
        data: [],
        error: 'Saved memory data could not be validated. It has not been overwritten.',
        ready: false,
      }
    }
    return { data: parsed, error: null, ready: true }
  } catch {
    return {
      data: [],
      error: 'Saved memory data could not be read. It has not been overwritten.',
      ready: false,
    }
  }
}

export function writePlannerState(
  state: PlannerState,
  storage: PlannerStorageAdapter = localStorage,
): StorageWrite {
  if (!isPlannerState(state)) {
    return { ok: false, error: 'Task data failed validation and was not saved.' }
  }

  try {
    storage.setItem(PLANNER_STORAGE_KEY, JSON.stringify(state))
    return { ok: true, error: null }
  } catch {
    return {
      ok: false,
      error: 'Could not save tasks in this browser. Check available device storage and try again.',
    }
  }
}

export function writeMemories(memories: MemoryRecord[]): StorageWrite {
  if (!isMemoryCollection(memories)) {
    return { ok: false, error: 'Memory data failed validation and was not saved.' }
  }

  try {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memories))
    return { ok: true, error: null }
  } catch {
    return {
      ok: false,
      error: 'Could not save memories in this browser. Check available device storage and try again.',
    }
  }
}
