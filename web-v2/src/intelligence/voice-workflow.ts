import { actionForPlan, executeCreateTasks } from './execute.ts'
import { createId } from './plan.ts'
import { runIntelligencePipeline } from './pipeline.ts'
import type {
  DayPlan,
  ExecutionResult,
  PipelineResult,
  PlannerState,
  TemporaryConversationContext,
} from './types.ts'

export type VoiceActionPhase =
  | 'ready'
  | 'transcript'
  | 'interpreting'
  | 'clarification'
  | 'awaiting-approval'
  | 'approved'
  | 'unsupported'
  | 'failure'

export interface VoiceActionStatus {
  phase: VoiceActionPhase
  message: string
  transcript?: string
}

export type PlannerPersistence = (state: PlannerState) => string | null

export function createVoiceSubmissionGate() {
  let claimed = false

  return {
    claim() {
      if (claimed) return false
      claimed = true
      return true
    },
    reset() {
      claimed = false
    },
  }
}

export function readyVoiceActionStatus(message = 'Ready when you are.'): VoiceActionStatus {
  return { phase: 'ready', message }
}

export function transcriptVoiceActionStatus(transcript: string): VoiceActionStatus {
  return {
    phase: 'transcript',
    message: 'Transcript ready to review.',
    transcript,
  }
}

export function interpretingVoiceActionStatus(transcript: string): VoiceActionStatus {
  return {
    phase: 'interpreting',
    message: 'Reviewing your request.',
    transcript,
  }
}

export function interpretVoiceTranscript(
  transcript: string,
  context: TemporaryConversationContext,
  now = new Date(),
): PipelineResult {
  return runIntelligencePipeline({
    requestId: createId('request'),
    text: transcript,
    receivedAt: now.toISOString(),
    context,
  }, { now })
}

export function voiceActionStatusForResult(
  transcript: string,
  result: PipelineResult,
): VoiceActionStatus {
  if (result.kind === 'proposal') {
    return {
      phase: 'awaiting-approval',
      message: 'Review the proposed tasks in Everyday. Nothing is saved yet.',
      transcript,
    }
  }

  if (result.kind === 'clarification') {
    return {
      phase: 'clarification',
      message: result.message,
      transcript,
    }
  }

  if (result.kind === 'unsupported') {
    return {
      phase: 'unsupported',
      message: result.message,
      transcript,
    }
  }

  if (result.kind === 'invalid') {
    return {
      phase: 'failure',
      message: result.message,
      transcript,
    }
  }

  return {
    phase: 'ready',
    message: result.message,
    transcript,
  }
}

export function approveVoicePlan(
  plan: DayPlan,
  current: PlannerState,
  persist: PlannerPersistence,
  now = new Date(),
): { result: ExecutionResult; state: PlannerState } {
  return executeCreateTasks(actionForPlan(plan), true, current, persist, now)
}

export function voiceActionStatusForApproval(
  transcript: string | undefined,
  result: ExecutionResult,
): VoiceActionStatus {
  if (result.status === 'succeeded') {
    return {
      phase: 'approved',
      message: 'Tasks saved.',
      transcript,
    }
  }

  return {
    phase: 'failure',
    message: result.error ?? 'The action could not be saved. Review the storage message and try again.',
    transcript,
  }
}
