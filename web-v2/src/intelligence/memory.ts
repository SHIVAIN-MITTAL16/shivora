import { createId } from './plan.ts'
import type { MemoryRecord } from './types.ts'

export type MemoryMutation =
  | { ok: true; memories: MemoryRecord[] }
  | { ok: false; error: string }

export function upsertMemory(
  current: MemoryRecord[],
  content: unknown,
  memoryId?: string,
  now = new Date(),
): MemoryMutation {
  if (typeof content !== 'string' || !content.trim() || content.trim().length > 500) {
    return { ok: false, error: 'Memory entries must contain 1 to 500 characters.' }
  }

  const trimmed = content.trim()
  const timestamp = now.toISOString()
  if (memoryId) {
    const existing = current.find((memory) => memory.id === memoryId)
    if (!existing) return { ok: false, error: 'That memory could not be found. Reload and try again.' }

    return {
      ok: true,
      memories: current.map((memory) => memory.id === memoryId
        ? { ...memory, content: trimmed, updatedAt: timestamp }
        : memory),
    }
  }

  const record: MemoryRecord = {
    id: createId('memory'),
    content: trimmed,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  return { ok: true, memories: [...current, record] }
}

export function removeMemory(current: MemoryRecord[], memoryId: string): MemoryMutation {
  if (!current.some((memory) => memory.id === memoryId)) {
    return { ok: false, error: 'That memory could not be found. Reload and try again.' }
  }
  return { ok: true, memories: current.filter((memory) => memory.id !== memoryId) }
}
