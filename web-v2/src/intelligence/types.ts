export type InferenceSource =
  | { kind: 'deterministic'; provider: 'shivora-local' }
  | { kind: 'llm'; provider: string }

export type PendingClarification = 'confirm_plan_day' | 'plan_day_tasks'

export interface TemporaryConversationContext {
  pendingClarification?: PendingClarification
}

export interface PipelineRequest {
  requestId: string
  text: string
  receivedAt: string
  context: TemporaryConversationContext
}

export type IntentName = 'plan_day' | 'unsupported'

export interface RetrievedContext {
  pendingClarification?: PendingClarification
}

export type IntentClassification =
  | { kind: 'plan_day' }
  | { kind: 'confirm_plan_day' }
  | { kind: 'unsupported' }
  | { kind: 'cancelled' }

export interface ExtractedTask {
  title: string
  dueDate?: string
  timeText?: string
  timeQualifier?: 'at' | 'by' | 'around'
  timeNeedsClarification?: boolean
  /** Absolute device timestamp for a relative-time reminder. */
  triggerAtMillis?: number
  recurrence?: 'daily'
}

export interface PlanTask extends ExtractedTask {
  id: string
}

export interface DayPlan {
  id: string
  intent: 'plan_day'
  interpretation: string
  summary: string
  tasks: PlanTask[]
  source: InferenceSource
  createdAt: string
  requiresConfirmation: true
}

export interface CreateTasksAction {
  type: 'create_tasks'
  planId: string
  tasks: PlanTask[]
}

export interface UpdateTaskAction {
  type: 'update_task'
  taskId: string
}

export interface CompleteTaskAction {
  type: 'complete_task'
  taskId: string
}

export interface DeleteTaskAction {
  type: 'delete_task'
  taskId: string
}

export interface SaveMemoryAction {
  type: 'save_memory'
  memoryId: string
}

export interface UpdateMemoryAction {
  type: 'update_memory'
  memoryId: string
}

export interface DeleteMemoryAction {
  type: 'delete_memory'
  memoryId: string
}

export type Action =
  | CreateTasksAction
  | UpdateTaskAction
  | CompleteTaskAction
  | DeleteTaskAction
  | SaveMemoryAction
  | UpdateMemoryAction
  | DeleteMemoryAction

export type TaskStatus = 'pending' | 'completed'

export interface TaskRecord extends ExtractedTask {
  id: string
  planId: string
  status: TaskStatus
  createdAt: string
  updatedAt: string
}

export type ExecutionStatus = 'succeeded' | 'denied' | 'failed'

export interface ExecutionResult {
  id: string
  actionType: Action['type']
  status: ExecutionStatus
  approved: boolean
  timestamp: string
  recordIds: string[]
  error?: string
}

export interface PlannerState {
  tasks: TaskRecord[]
  executions: ExecutionResult[]
}

export interface MemoryRecord {
  id: string
  content: string
  createdAt: string
  updatedAt: string
}

export type PipelineResult =
  | { kind: 'invalid'; message: string }
  | {
      kind: 'clarification'
      intent: IntentName
      source: InferenceSource
      message: string
      nextContext: TemporaryConversationContext
    }
  | {
      kind: 'unsupported'
      intent: 'unsupported'
      source: InferenceSource
      message: string
      nextContext: TemporaryConversationContext
    }
  | {
      kind: 'cancelled'
      source: InferenceSource
      message: string
      nextContext: TemporaryConversationContext
    }
  | {
      kind: 'proposal'
      intent: 'plan_day'
      source: InferenceSource
      plan: DayPlan
      action: CreateTasksAction
    }

export interface IntelligenceProvider {
  readonly source: InferenceSource
  classify(input: string, context: RetrievedContext): IntentClassification
}
