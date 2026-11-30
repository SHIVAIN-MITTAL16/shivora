import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp, Check, Pencil, RotateCcw, Save, Sparkles } from 'lucide-react'
import {
  editStudySession,
  understandStudentPlannerConversation,
  validateStudentStudyPlan,
  type StudentStudyPlan,
  type StudyDay,
  type StudySession,
} from '@/intelligence/student-planner'

function formatDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00`))
}

function minutesIn(day: StudyDay) {
  return day.sessions.reduce((total, session) => total + session.durationMinutes, 0)
}

function SessionRow({
  dayIndex,
  session,
  subjects,
  editable,
  onEdit,
  onRemove,
}: {
  dayIndex: number
  session: StudySession
  subjects: string[]
  editable: boolean
  onEdit: (dayIndex: number, sessionId: string, updates: Partial<Pick<StudySession, 'durationMinutes' | 'subject' | 'topic'>>) => void
  onRemove: (dayIndex: number, sessionId: string) => void
}) {
  const [editing, setEditing] = useState(false)
  return <article className={`student-session student-session-${session.kind}`}>
    <div className="student-session-line">
      <span className="student-session-kind">{session.kind}</span>
      <div className="student-session-copy">
        <strong>{session.title}</strong>
        <span>{session.subject}{session.topic ? ` / ${session.topic}` : ''}</span>
      </div>
      <span className="student-session-duration">{session.durationMinutes}m</span>
      {editable && <button type="button" className="student-icon-button" aria-label={`Edit ${session.title}`} onClick={() => setEditing(!editing)}><Pencil size={14} /></button>}
    </div>
    {editable && editing && <div className="student-session-editor">
      <label>Minutes<input aria-label={`${session.title} duration`} type="number" min="5" max="180" step="5" value={session.durationMinutes}
        onChange={(event) => onEdit(dayIndex, session.id, { durationMinutes: Number(event.target.value) })} /></label>
      {session.subject && <label>Subject<select aria-label={`${session.title} subject`} value={session.subject}
        onChange={(event) => onEdit(dayIndex, session.id, { subject: event.target.value })}>
        {subjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
      </select></label>}
      {session.kind !== 'break' && <label className="student-topic-edit">Topic<input aria-label={`${session.title} topic`} value={session.topic ?? ''} placeholder="Optional"
        onChange={(event) => onEdit(dayIndex, session.id, { topic: event.target.value })} /></label>}
      <button type="button" className="student-text-button" onClick={() => onRemove(dayIndex, session.id)}>Remove block</button>
    </div>}
  </article>
}

function StudentWeek({
  plan,
  editable,
  onEdit,
  onRemove,
  onAdd,
}: {
  plan: StudentStudyPlan
  editable: boolean
  onEdit: (dayIndex: number, sessionId: string, updates: Partial<Pick<StudySession, 'durationMinutes' | 'subject' | 'topic'>>) => void
  onRemove: (dayIndex: number, sessionId: string) => void
  onAdd: (dayIndex: number) => void
}) {
  return <div className="student-week">
    {plan.days.map((day, dayIndex) => <details className="student-day" key={day.date} open={dayIndex === 0}>
      <summary>
        <span className="student-day-date"><span><small>DAY {dayIndex + 1}</small><strong>{formatDate(day.date)}</strong></span><small className="student-day-window">{day.windowLabel}</small></span>
        <span className="student-day-total">{minutesIn(day)} min <span aria-hidden="true">/</span> {day.sessions.length} blocks</span>
      </summary>
      <div className="student-day-content">
        {day.sessions.map((session) => <SessionRow key={session.id} dayIndex={dayIndex} session={session}
          subjects={plan.requirements.subjects} editable={editable} onEdit={onEdit} onRemove={onRemove} />)}
        {editable && <button type="button" className="student-text-button student-add-block" onClick={() => onAdd(dayIndex)}>+ Add a block</button>}
      </div>
    </details>)}
  </div>
}

export function StudentPlanner({
  savedPlan,
  canPersist,
  storageError,
  onApprove,
}: {
  savedPlan: StudentStudyPlan | null
  canPersist: boolean
  storageError: string | null
  onApprove: (plan: StudentStudyPlan) => boolean
}) {
  const [messages, setMessages] = useState<string[]>([])
  const [input, setInput] = useState('')
  const [draft, setDraft] = useState<StudentStudyPlan | null>(null)
  const [notice, setNotice] = useState('')
  const lastGeneratedRequirements = useRef<string | null>(null)
  const keyboardCloseTimer = useRef<number | null>(null)
  const understanding = useMemo(
    () => understandStudentPlannerConversation(messages, input),
    [messages, input],
  )

  useEffect(() => {
    if (!understanding.plan) return
    const signature = JSON.stringify(understanding.requirements)
    if (signature === lastGeneratedRequirements.current) return
    lastGeneratedRequirements.current = signature
    setDraft(understanding.plan)
    setNotice('Draft ready. It will only be saved if you approve it.')
  }, [understanding])

  useEffect(() => () => {
    if (keyboardCloseTimer.current !== null) window.clearTimeout(keyboardCloseTimer.current)
    document.documentElement.classList.remove('planner-keyboard-open')
  }, [])

  function onComposerFocus() {
    if (keyboardCloseTimer.current !== null) window.clearTimeout(keyboardCloseTimer.current)
    document.documentElement.classList.add('planner-keyboard-open')
  }

  function onComposerBlur() {
    if (keyboardCloseTimer.current !== null) window.clearTimeout(keyboardCloseTimer.current)
    keyboardCloseTimer.current = window.setTimeout(() => {
      document.documentElement.classList.remove('planner-keyboard-open')
      keyboardCloseTimer.current = null
    }, 250)
  }

  function sendMessage() {
    const message = input.trim()
    if (!message) return
    const nextMessages = [...messages, message]
    const nextUnderstanding = understandStudentPlannerConversation(nextMessages)
    setMessages(nextMessages)
    setInput('')
    if (nextUnderstanding.plan) {
      const signature = JSON.stringify(nextUnderstanding.requirements)
      if (signature !== lastGeneratedRequirements.current) {
        lastGeneratedRequirements.current = signature
        setDraft(nextUnderstanding.plan)
        setNotice('Updated draft ready. It is not saved yet.')
      }
    } else {
      setDraft(null)
    }
  }

  function editBlock(dayIndex: number, sessionId: string, updates: Partial<Pick<StudySession, 'durationMinutes' | 'subject' | 'topic'>>) {
    if (!draft) return
    try {
      setDraft(editStudySession(draft, dayIndex, sessionId, updates))
      setNotice('Draft updated. Approve when it looks right.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'That change exceeds the time you have available.')
    }
  }

  function removeBlock(dayIndex: number, sessionId: string) {
    if (!draft) return
    const next = { ...draft, days: draft.days.map((day, index) => index === dayIndex ? { ...day, sessions: day.sessions.filter(({ id }) => id !== sessionId) } : day) }
    const checked = validateStudentStudyPlan(next)
    if (!checked.ok) { setNotice(checked.message); return }
    setDraft(next)
    setNotice('Block removed from the draft.')
  }

  function addBlock(dayIndex: number) {
    if (!draft) return
    const id = `d${dayIndex + 1}-custom-${Date.now()}`
    const subject = draft.requirements.subjects[0]
    const next = { ...draft, days: draft.days.map((item, index) => index === dayIndex ? {
      ...item,
      sessions: [...item.sessions, { id, kind: 'study' as const, title: `Focused study - ${subject}`, durationMinutes: 15, subject }],
    } : item) }
    const checked = validateStudentStudyPlan(next)
    if (!checked.ok) { setNotice(checked.message); return }
    setDraft(next)
    setNotice('A 15 minute block was added.')
  }

  function regenerate() {
    if (!understanding.plan) return
    setDraft(understanding.plan)
    setNotice('A fresh draft is ready. Review it before saving.')
  }

  function approve() {
    if (!draft) return
    const approved = { ...draft, approvedAt: new Date().toISOString() }
    if (!onApprove(approved)) { setNotice('The plan was not saved. Check device storage and try again.'); return }
    setMessages([])
    setInput('')
    setDraft(null)
    lastGeneratedRequirements.current = null
    setNotice('Approved and saved on this device.')
  }

  function editSavedPlan() {
    if (!savedPlan) return
    setDraft({ ...savedPlan, approvedAt: undefined })
    setNotice('Editing a copy. The saved version stays unchanged until you approve this one.')
  }

  return <section className="screen inner-screen student-planner-screen" aria-labelledby="student-planner-title">
    <div className="student-planner-heading">
      <div><span className="micro-label">SHIVORA STUDY PLANNER</span><h1 id="student-planner-title">Let's map your week<span className="period">.</span></h1></div>
      <Sparkles size={20} aria-hidden="true" />
    </div>

    {savedPlan && !draft && <details className="student-saved-plan">
      <summary><span><Check size={15} /> Saved study plan</span><span>{savedPlan.requirements.subjects.join(' / ')}</span></summary>
      <p>{savedPlan.requirements.availableDailyHours} hours/day · Deadline {formatDate(savedPlan.requirements.deadlineDate)}</p>
      <StudentWeek plan={savedPlan} editable={false} onEdit={() => undefined} onRemove={() => undefined} onAdd={() => undefined} />
      <button type="button" className="student-text-button" onClick={editSavedPlan}>Edit this plan</button>
    </details>}

    <section className="student-conversation" aria-label="Study planning conversation">
      <div className="student-chat-log" aria-live="polite">
        {messages.map((message, index) => <p className="student-user-message" key={`${index}-${message}`}>{message}</p>)}
        {understanding.followUp
          ? <p className="student-assistant-message">{understanding.followUp}</p>
          : understanding.plan
            ? <p className="student-assistant-message">I've got what I need. Your draft is ready below.</p>
            : messages.length === 0 && !input.trim()
              ? <p className="student-assistant-message">Tell me what you're studying, how much time you have, and when you need to be ready.</p>
              : null}
        {understanding.validationMessage && <p className="student-assistant-message">{understanding.validationMessage}</p>}
      </div>

      <div className="student-extracted" aria-label="Details understood so far">
        {understanding.requirements.subjects.map((subject) => <span className="student-chip" key={subject}>{subject}</span>)}
        {understanding.requirements.availableDailyHours !== null && <span className="student-chip">{understanding.requirements.availableDailyHours} h/day</span>}
        {understanding.requirements.collegeWorkTimings && <span className="student-chip">College/work noted</span>}
        {understanding.requirements.deadlineDate && <span className="student-chip">Due {formatDate(understanding.requirements.deadlineDate)}</span>}
        {understanding.requirements.difficultSubjects.map((subject) => <span className="student-chip student-chip-priority" key={`difficult-${subject}`}>Focus: {subject}</span>)}
        {Object.entries(understanding.requirements.priorityTopics).flatMap(([subject, topics]) => topics.map((topic) => <span className="student-chip student-chip-priority" key={`${subject}-${topic}`}>{subject}: {topic}</span>))}
      </div>

      <div className="student-composer">
        <label htmlFor="student-conversation-input">Talk or type</label>
        <textarea id="student-conversation-input" rows={3} value={input} onChange={(event) => setInput(event.target.value)}
          onFocus={onComposerFocus}
          onBlur={onComposerBlur}
          placeholder="I'm studying Physics and Chemistry..." />
        <div className="student-composer-footer"><span>Tap the keyboard mic to dictate with Wispr Flow.</span>
          <button type="button" className="student-send-button" onClick={sendMessage} disabled={!input.trim()} aria-label="Send message"><ArrowUp size={18} /></button>
        </div>
      </div>
    </section>

    {draft && <section className="student-result" aria-label="Seven-day timetable draft">
      <header className="student-result-heading">
        <div><span className="micro-label">SEVEN DAYS</span><h2>Your study week</h2></div>
        <button type="button" className="student-save-button" disabled={!canPersist || !validateStudentStudyPlan(draft).ok} onClick={approve}><Save size={15} /> Approve and save</button>
      </header>
      <div className="student-result-context">
        <span>{draft.requirements.subjects.join(' / ')}</span>
        <span>{draft.requirements.availableDailyHours} h/day</span>
        <span>{draft.requirements.collegeWorkTimings}</span>
        <span>Deadline {formatDate(draft.requirements.deadlineDate)}</span>
      </div>
      <StudentWeek plan={draft} editable onEdit={editBlock} onRemove={removeBlock} onAdd={addBlock} />
      <div className="student-result-footer">
        <button type="button" className="student-text-button" onClick={regenerate}><RotateCcw size={14} /> Regenerate</button>
        <span>Nothing is saved until you approve.</span>
      </div>
    </section>}

    {(notice || storageError || !canPersist) && <p className="student-notice" role="status">{storageError ?? (!canPersist ? 'Local storage is unavailable, so this plan cannot be saved.' : notice)}</p>}
  </section>
}
