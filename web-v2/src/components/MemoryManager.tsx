import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { AnimatedModal } from '@/components/ui/animated-modal'
import type { MemoryRecord } from '@/intelligence/types'

interface MemoryManagerProps {
  memories: MemoryRecord[]
  canPersist: boolean
  storageError: string | null
  onSave: (content: string, memoryId?: string) => boolean
  onDelete: (memoryId: string) => boolean
}

export function MemoryManager({
  memories,
  canPersist,
  storageError,
  onSave,
  onDelete,
}: MemoryManagerProps) {
  const [content, setContent] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<MemoryRecord | null>(null)
  const [validationMessage, setValidationMessage] = useState<string | null>(null)

  function submitMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = content.trim()
    if (!trimmed) {
      setValidationMessage('Write a memory before saving it.')
      return
    }
    if (trimmed.length > 500) {
      setValidationMessage('Keep a memory under 500 characters.')
      return
    }
    if (onSave(trimmed, editingId ?? undefined)) {
      setContent('')
      setEditingId(null)
      setValidationMessage(null)
    }
  }

  function startEditing(memory: MemoryRecord) {
    setEditingId(memory.id)
    setContent(memory.content)
    setValidationMessage(null)
  }

  function confirmDelete() {
    if (deleteTarget && onDelete(deleteTarget.id)) setDeleteTarget(null)
  }

  return (
    <section className="memory-manager" aria-label="User-controlled saved memories">
      {storageError && <p className="storage-message" role="alert">{storageError}</p>}

      <form className="memory-entry-form" onSubmit={submitMemory}>
        <label htmlFor="memory-entry">
          {editingId ? 'Edit saved memory' : 'Add a memory'}
        </label>
        <textarea
          id="memory-entry"
          value={content}
          maxLength={500}
          rows={3}
          onChange={(event) => setContent(event.target.value)}
          placeholder="What would you like to remember?"
          aria-describedby="memory-control-note"
        />
        <div className="memory-form-footer">
          <span>{content.length}/500</span>
          <div>
            {editingId && (
              <button
                className="text-action"
                type="button"
                onClick={() => {
                  setContent('')
                  setEditingId(null)
                  setValidationMessage(null)
                }}
              >
                <X size={14} aria-hidden="true" /> Cancel edit
              </button>
            )}
            <button className="modal-primary" type="submit" disabled={!canPersist || !content.trim()}>
              {editingId ? 'Save changes' : <><Plus size={15} aria-hidden="true" /> Save memory</>}
            </button>
          </div>
        </div>
        <p id="memory-control-note" className="memory-control-note">
          Save only what matters to you.
        </p>
        {validationMessage && <p className="form-message" role="alert">{validationMessage}</p>}
      </form>

      {memories.length > 0 ? (
        <ul className="memory-record-list" aria-label="Saved memories">
          {memories.map((memory) => (
            <li className="memory-record" key={memory.id}>
              <p>{memory.content}</p>
              <div className="memory-record-controls">
                <button
                  className="task-icon-button"
                  type="button"
                  disabled={!canPersist}
                  onClick={() => startEditing(memory)}
                  aria-label={`Edit memory: ${memory.content}`}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button
                  className="task-icon-button"
                  type="button"
                  disabled={!canPersist}
                  onClick={() => setDeleteTarget(memory)}
                  aria-label={`Delete memory: ${memory.content}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="memory-empty">No memories yet.</p>
      )}

      <AnimatedModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete this memory?"
        description="This can't be undone."
        footer={
          <>
            <button className="modal-secondary" type="button" onClick={() => setDeleteTarget(null)}>Keep memory</button>
            <button className="modal-primary modal-danger" type="button" onClick={confirmDelete}>Delete memory</button>
          </>
        }
      >
        {deleteTarget && <p className="confirm-detail">{deleteTarget.content}</p>}
      </AnimatedModal>
    </section>
  )
}
