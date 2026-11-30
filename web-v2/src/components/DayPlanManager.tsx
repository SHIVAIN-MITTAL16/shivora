import { useState, type FormEvent } from 'react'
import { Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { AnimatedModal } from '@/components/ui/animated-modal'
import { NativeReminderControls } from '@/components/NativeReminderControls'
import { createId } from '@/intelligence/plan'
import type { DayPlan, TaskRecord } from '@/intelligence/types'
import { formatTaskSchedule, isAmbiguousLocalTime } from '@/lib/local-time'
import type { NativeReminderSnapshot } from '@/lib/native-reminders'

type EditableTaskFields = Pick<TaskRecord, 'title' | 'dueDate' | 'timeText' | 'timeQualifier' | 'timeNeedsClarification' | 'recurrence' | 'status'>

interface DayPlanManagerProps {
  pendingPlan: DayPlan | null
  tasks: TaskRecord[]
  canPersist: boolean
  storageError: string | null
  onChangePlan: (plan: DayPlan) => void
  onApprovePlan: (plan: DayPlan) => boolean
  onDiscardPlan: () => void
  onUpdateTask: (taskId: string, updates: Partial<EditableTaskFields>) => boolean
  onDeleteTask: (taskId: string) => boolean
  nativeReminderSnapshot: NativeReminderSnapshot
  nativeReminderErrors: Record<string, string>
  onScheduleNativeReminder: (task: TaskRecord) => void
  onCancelNativeReminder: (taskId: string) => void
  onSnoozeNativeReminder: (taskId: string) => void
  onSetNativeReminderSpeech: (taskId: string, enabled: boolean) => void
  onRequestNativeNotifications: () => void
  onOpenNativeNotificationSettings: () => void
  onOpenNativeExactAlarmSettings: () => void
}

export function DayPlanManager({
  pendingPlan,
  tasks,
  canPersist,
  storageError,
  onChangePlan,
  onApprovePlan,
  onDiscardPlan,
  onUpdateTask,
  onDeleteTask,
  nativeReminderSnapshot,
  nativeReminderErrors,
  onScheduleNativeReminder,
  onCancelNativeReminder,
  onSnoozeNativeReminder,
  onSetNativeReminderSpeech,
  onRequestNativeNotifications,
  onOpenNativeNotificationSettings,
  onOpenNativeExactAlarmSettings,
}: DayPlanManagerProps) {
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editTime, setEditTime] = useState('')
  const [editQualifier, setEditQualifier] = useState<EditableTaskFields['timeQualifier']>('at')
  const [editRecurrence, setEditRecurrence] = useState<EditableTaskFields['recurrence']>()
  const [deleteTarget, setDeleteTarget] = useState<TaskRecord | null>(null)
  const [planError, setPlanError] = useState<string | null>(null)

  function updateDraftTask(taskId: string, updates: Partial<DayPlan['tasks'][number]>) {
    if (!pendingPlan) return
    onChangePlan({
      ...pendingPlan,
      tasks: pendingPlan.tasks.map((task) => task.id === taskId ? { ...task, ...updates } : task),
    })
    setPlanError(null)
  }

  function startEditing(task: TaskRecord) {
    setEditingTaskId(task.id)
    setEditTitle(task.title)
    setEditDate(task.dueDate ?? '')
    setEditTime(task.timeText ?? '')
    setEditQualifier(task.timeQualifier ?? 'at')
    setEditRecurrence(task.recurrence)
  }

  function saveTaskEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingTaskId || !editTitle.trim()) return

    const originalTime = tasks.find(({ id }) => id === editingTaskId)?.timeText ?? ''
    const saved = onUpdateTask(editingTaskId, {
      title: editTitle.trim(),
      dueDate: editDate || undefined,
      timeText: editTime.trim() || undefined,
      timeQualifier: editTime.trim() ? editQualifier : undefined,
      timeNeedsClarification: editTime.trim()
        ? editTime.trim() === originalTime
          ? tasks.find(({ id }) => id === editingTaskId)?.timeNeedsClarification
          : isAmbiguousLocalTime(editTime)
        : undefined,
      recurrence: editRecurrence,
    })
    if (saved) setEditingTaskId(null)
  }

  function approvePlan() {
    if (!pendingPlan || !pendingPlan.tasks.length) return
    if (pendingPlan.tasks.some((task) => !task.title.trim())) {
      setPlanError('Give every task a name or remove the empty task before approval.')
      return
    }
    if (!onApprovePlan(pendingPlan)) {
      setPlanError('The plan was not saved. Review the storage message and try again.')
    }
  }

  function confirmDelete() {
    if (deleteTarget && onDeleteTask(deleteTarget.id)) setDeleteTarget(null)
  }

  return (
    <section className="day-plan-manager" aria-label="Day plan and saved tasks">
      {storageError && <p className="storage-message" role="alert">{storageError}</p>}

      {pendingPlan && (
        <section className="plan-review-card" aria-labelledby="plan-review-heading">
          <div className="plan-review-heading">
            <div>
              <span className="micro-label">{pendingPlan.interpretation === 'Prepare reminder notes' ? 'REMINDER AWAITING APPROVAL' : 'ACTION AWAITING APPROVAL'}</span>
              <h2 id="plan-review-heading">{pendingPlan.interpretation === 'Prepare reminder notes' ? 'Review reminder' : 'Your day plan'}</h2>
            </div>
          </div>

          <div className="plan-draft-list">
            {pendingPlan.tasks.map((task, index) => (
              <fieldset className="plan-draft-task" key={task.id}>
                <legend>Task {index + 1}</legend>
                <label>
                  Task
                  <input
                    value={task.title}
                    maxLength={160}
                    onChange={(event) => updateDraftTask(task.id, { title: event.target.value })}
                    aria-label={`Task ${index + 1} title`}
                  />
                </label>
                <div className="plan-detail-fields">
                  <label>
                    Date
                    <input
                      type="date"
                      value={task.dueDate ?? ''}
                      onChange={(event) => updateDraftTask(task.id, { dueDate: event.target.value || undefined })}
                      aria-label={`Task ${index + 1} date`}
                    />
                  </label>
                  <label>
                    Time
                    <input
                      value={task.timeText ?? ''}
                      maxLength={40}
                      placeholder="e.g. 4:30 PM or morning"
                      onChange={(event) => updateDraftTask(task.id, { timeText: event.target.value || undefined })}
                      aria-label={`Task ${index + 1} time`}
                    />
                  </label>
                  <label>
                    Timing
                    <select
                      value={task.timeQualifier ?? 'at'}
                      onChange={(event) => updateDraftTask(task.id, {
                        timeQualifier: event.target.value as EditableTaskFields['timeQualifier'],
                      })}
                      aria-label={`Task ${index + 1} timing`}
                    >
                      <option value="at">At</option>
                      <option value="by">By</option>
                      <option value="around">Around</option>
                    </select>
                  </label>
                </div>
                {task.recurrence && <label className="medicine-repeat-field">Repeat schedule
                  <select value={task.recurrence} onChange={(event) => updateDraftTask(task.id, { recurrence: event.target.value === 'daily' ? 'daily' : undefined })} aria-label={`Task ${index + 1} repeat schedule`}>
                    <option value="daily">Every day</option><option value="once">One time</option>
                  </select>
                </label>}
                <button
                  className="text-action plan-remove-task"
                  type="button"
                  onClick={() => {
                    onChangePlan({
                      ...pendingPlan,
                      tasks: pendingPlan.tasks.filter(({ id }) => id !== task.id),
                    })
                    setPlanError(null)
                  }}
                >
                  <X size={14} aria-hidden="true" /> Remove from draft
                </button>
              </fieldset>
            ))}
          </div>

          <button
            className="text-action plan-add-task"
            type="button"
            onClick={() => {
              onChangePlan({
                ...pendingPlan,
                tasks: [...pendingPlan.tasks, { id: createId('task'), title: '' }],
              })
              setPlanError(null)
            }}
          >
            <Plus size={15} aria-hidden="true" /> Add a task
          </button>

          {planError && <p className="form-message" role="alert">{planError}</p>}
          <div className="plan-review-actions">
            <button className="modal-secondary" type="button" onClick={onDiscardPlan}>
              {pendingPlan.interpretation === 'Prepare reminder notes' ? 'Discard reminder' : 'Discard unapproved plan'}
            </button>
            <button
              className="modal-primary"
              type="button"
              disabled={!canPersist || pendingPlan.tasks.length === 0}
              onClick={approvePlan}
            >
              <Check size={16} aria-hidden="true" /> {pendingPlan.interpretation === 'Prepare reminder notes' ? 'Approve reminder' : 'Approve plan and save tasks'}
            </button>
          </div>
        </section>
      )}

      {tasks.length > 0 && (
        <section className="saved-tasks" aria-labelledby="saved-tasks-heading">
          <div className="saved-tasks-heading">
            <div>
              <span className="micro-label">SAVED TASKS</span>
              <h2 id="saved-tasks-heading">Your tasks</h2>
            </div>
            <span className="task-count">{tasks.filter(({ status }) => status === 'pending').length} open</span>
          </div>
          <ul className="saved-task-list">
            {tasks.map((task) => {
              const details = [formatTaskSchedule(task), task.recurrence === 'daily' ? 'Repeats every day' : ''].filter(Boolean).join(' · ')
              const editing = editingTaskId === task.id
              return (
                <li className={`saved-task ${task.status === 'completed' ? 'is-completed' : ''}`} key={task.id}>
                  {editing ? (
                    <form className="task-edit-form" onSubmit={saveTaskEdit}>
                      <label>
                        Task
                        <input
                          autoFocus
                          value={editTitle}
                          maxLength={160}
                          onChange={(event) => setEditTitle(event.target.value)}
                        />
                      </label>
                      <div className="plan-detail-fields">
                        <label>
                          Date
                          <input type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} />
                        </label>
                        <label>
                          Time
                          <input
                            value={editTime}
                            maxLength={40}
                            placeholder="e.g. 4:30 PM or morning"
                            onChange={(event) => setEditTime(event.target.value)}
                          />
                        </label>
                        <label>
                          Timing
                          <select
                            value={editQualifier}
                            onChange={(event) => setEditQualifier(event.target.value as EditableTaskFields['timeQualifier'])}
                          >
                            <option value="at">At</option>
                            <option value="by">By</option>
                            <option value="around">Around</option>
                          </select>
                        </label>
                        {tasks.find((item) => item.id === editingTaskId)?.recurrence && <label>
                          Repeat
                          <select value={editRecurrence ?? 'once'} onChange={(event) => setEditRecurrence(event.target.value === 'daily' ? 'daily' : undefined)} aria-label="Reminder repeat schedule">
                            <option value="daily">Every day</option><option value="once">One time</option>
                          </select>
                        </label>}
                      </div>
                      <div className="task-controls">
                        <button className="task-button" type="submit" disabled={!editTitle.trim()}>
                          <Check size={15} aria-hidden="true" /> Save edit
                        </button>
                        <button className="task-button" type="button" onClick={() => setEditingTaskId(null)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="saved-task-copy">
                        <span className="task-status-label">{task.status === 'completed' ? 'Completed' : 'To do'}</span>
                        <h3>{task.title}</h3>
                        {details && <p>{details}</p>}
                        <NativeReminderControls
                          task={task}
                          snapshot={nativeReminderSnapshot}
                          operationError={nativeReminderErrors[task.id]}
                          onSchedule={onScheduleNativeReminder}
                          onCancel={onCancelNativeReminder}
                          onSnooze={onSnoozeNativeReminder}
                          onSetSpeech={onSetNativeReminderSpeech}
                          onRequestNotifications={onRequestNativeNotifications}
                          onOpenNotificationSettings={onOpenNativeNotificationSettings}
                          onOpenExactAlarmSettings={onOpenNativeExactAlarmSettings}
                        />
                      </div>
                      <div className="task-controls">
                        <button
                          className="task-button"
                          type="button"
                          disabled={!canPersist}
                          onClick={() => onUpdateTask(task.id, {
                            status: task.status === 'completed' ? 'pending' : 'completed',
                          })}
                          aria-label={task.status === 'completed' ? `Reopen ${task.title}` : `Complete ${task.title}`}
                        >
                          {task.status === 'completed'
                            ? <><RotateCcw size={15} aria-hidden="true" /> Reopen</>
                            : <><Check size={15} aria-hidden="true" /> Complete</>}
                        </button>
                        <button
                          className="task-icon-button"
                          type="button"
                          disabled={!canPersist}
                          onClick={() => startEditing(task)}
                          aria-label={`Edit ${task.title}`}
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          className="task-icon-button"
                          type="button"
                          disabled={!canPersist}
                          onClick={() => setDeleteTarget(task)}
                          aria-label={`Delete ${task.title}`}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <AnimatedModal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete this task?"
        description="This can't be undone."
        footer={
          <>
            <button className="modal-secondary" type="button" onClick={() => setDeleteTarget(null)}>Keep task</button>
            <button className="modal-primary modal-danger" type="button" onClick={confirmDelete}>Delete task</button>
          </>
        }
      >
        {deleteTarget && <p className="confirm-detail">{deleteTarget.title}</p>}
      </AnimatedModal>
    </section>
  )
}
