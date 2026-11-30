import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp, Check, Pencil, RotateCcw, Save, WalletCards } from 'lucide-react'
import {
  addFinanceAction,
  editFinanceAction,
  editFinanceItem,
  editSavingsGoal,
  removeFinanceAction,
  understandProfessionalPlannerConversation,
  type FinanceAction,
  type FinanceDay,
  type FinanceFrequency,
  type FinanceItem,
  type FinanceReminderCandidate,
  type ProfessionalFinancePlan,
} from '@/intelligence/professional-finance'
import type { NativeReminderResult } from '@/lib/native-reminders'

const frequencies: FinanceFrequency[] = ['daily', 'weekly', 'monthly', 'annual', 'one-time']

function money(amount: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.round(amount))
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(`${value}T12:00:00`))
}

function FinanceItemEditor({ item, editable, onUpdate }: { item: FinanceItem; editable: boolean; onUpdate: (updates: Partial<Pick<FinanceItem, 'amount' | 'frequency' | 'estimated'>>) => void }) {
  const [editing, setEditing] = useState(false)
  return <div className="finance-item-row">
    <div className="finance-item-main"><strong>{item.label}</strong><span>{item.category} · {item.frequency ?? 'period needed'}{item.estimated ? ' · estimate' : ''}</span></div>
    <strong className="finance-item-amount">{money(item.amount)}{item.frequency && item.frequency !== 'one-time' ? ` / ${item.frequency === 'annual' ? 'year' : item.frequency === 'weekly' ? 'week' : item.frequency === 'daily' ? 'day' : 'month'}` : ''}</strong>
    {editable && <button type="button" className="finance-icon-button" aria-label={`Edit ${item.label}`} onClick={() => setEditing(!editing)}><Pencil size={13} /></button>}
    {editable && editing && <div className="finance-item-editor">
      <label>Amount<input type="number" min="0" value={item.amount} onChange={(event) => onUpdate({ amount: Number(event.target.value), estimated: true })} /></label>
      <label>Period<select value={item.frequency ?? ''} onChange={(event) => onUpdate({ frequency: event.target.value as FinanceFrequency, estimated: true })}>
        {frequencies.map((frequency) => <option value={frequency} key={frequency}>{frequency}</option>)}
      </select></label>
    </div>}
  </div>
}

function FinanceActionEditor({
  action,
  editable,
  onUpdate,
  onRemove,
  onScheduleReminder,
  reminderAvailable,
}: {
  action: FinanceAction
  editable: boolean
  onUpdate: (updates: Partial<Pick<FinanceAction, 'title' | 'detail'>>) => void
  onRemove: () => void
  onScheduleReminder?: (reminder: FinanceReminderCandidate) => Promise<NativeReminderResult>
  reminderAvailable: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(action.title)
  const [detail, setDetail] = useState(action.detail)
  const [reminderMessage, setReminderMessage] = useState('')
  async function schedule() {
    if (!action.reminder || !onScheduleReminder) return
    const result = await onScheduleReminder(action.reminder)
    setReminderMessage(result.ok ? 'Android reminder scheduled.' : result.error ?? 'Android could not schedule that reminder.')
  }
  return <article className={`finance-action finance-action-${action.kind}`}>
    <div className="finance-action-top"><span>{action.kind}</span>{action.amount !== undefined && <strong>{money(action.amount)}</strong>}
      {editable && <button type="button" className="finance-icon-button" aria-label={`Edit ${action.title}`} onClick={() => setEditing(!editing)}><Pencil size={13} /></button>}
    </div>
    {editable && editing ? <div className="finance-action-edit">
      <input aria-label="Weekly action title" value={title} onChange={(event) => setTitle(event.target.value)} />
      <textarea aria-label="Weekly action details" rows={2} value={detail} onChange={(event) => setDetail(event.target.value)} />
      <div><button type="button" className="finance-mini-action" onClick={() => { onUpdate({ title: title.trim(), detail: detail.trim() }); setEditing(false) }}>Apply</button>
        <button type="button" className="finance-mini-action" onClick={onRemove}>Remove</button></div>
    </div> : <><strong className="finance-action-title">{action.title}</strong><p>{action.detail}</p></>}
    {action.reminder && reminderAvailable && !reminderMessage && <button type="button" className="finance-reminder-button" onClick={() => void schedule()}>Set Android reminder</button>}
    {reminderMessage && <small className="finance-reminder-status" role="status">{reminderMessage}</small>}
  </article>
}

function FinanceWeek({
  plan,
  editable,
  onEdit,
  onRemove,
  onAdd,
  onScheduleReminder,
  reminderAvailable,
}: {
  plan: ProfessionalFinancePlan
  editable: boolean
  onEdit: (date: string, id: string, updates: Partial<Pick<FinanceAction, 'title' | 'detail'>>) => void
  onRemove: (date: string, id: string) => void
  onAdd: (date: string) => void
  onScheduleReminder?: (reminder: FinanceReminderCandidate) => Promise<NativeReminderResult>
  reminderAvailable: boolean
}) {
  return <div className="finance-week-list">
    {plan.week.map((day: FinanceDay, index) => <details className="finance-day" key={day.date} open={index === 0}>
      <summary><span><small>DAY {index + 1}</small><strong>{formatDate(day.date)}</strong></span><em>{day.actions.length} actions</em></summary>
      <div className="finance-day-actions">
        {day.actions.map((action) => <FinanceActionEditor key={action.id} action={action} editable={editable} reminderAvailable={reminderAvailable}
          onUpdate={(updates) => onEdit(day.date, action.id, updates)} onRemove={() => onRemove(day.date, action.id)} onScheduleReminder={onScheduleReminder} />)}
        {editable && <button type="button" className="finance-text-button" onClick={() => onAdd(day.date)}>+ Add a weekly action</button>}
        {!editable && day.actions.length === 0 && <p className="finance-muted">No scheduled bill or commitment supplied for this day.</p>}
      </div>
    </details>)}
  </div>
}

function FinanceResult({
  plan,
  saved,
  canPersist,
  onApprove,
  onEditItem,
  onEditGoal,
  onEditAction,
  onRemoveAction,
  onAddAction,
  onRegenerate,
  onScheduleReminder,
  reminderAvailable,
}: {
  plan: ProfessionalFinancePlan
  saved: boolean
  canPersist: boolean
  onApprove?: () => void
  onEditItem: (id: string, updates: Partial<Pick<FinanceItem, 'amount' | 'frequency' | 'estimated'>>) => void
  onEditGoal: (amount: number, frequency: FinanceFrequency) => void
  onEditAction: (date: string, id: string, updates: Partial<Pick<FinanceAction, 'title' | 'detail'>>) => void
  onRemoveAction: (date: string, id: string) => void
  onAddAction: (date: string) => void
  onRegenerate?: () => void
  onScheduleReminder?: (reminder: FinanceReminderCandidate) => Promise<NativeReminderResult>
  reminderAvailable: boolean
}) {
  const analysis = plan.analysis
  const [goalEditing, setGoalEditing] = useState(false)
  const [goalAmount, setGoalAmount] = useState(plan.details.savingsGoal?.amount ?? 0)
  const [goalFrequency, setGoalFrequency] = useState<FinanceFrequency>(plan.details.savingsGoal?.frequency ?? 'monthly')
  return <section className="professional-finance-result" aria-label={saved ? 'Saved monthly finance plan' : 'Finance plan draft'}>
    <header className="finance-result-heading">
      <div><span className="micro-label">PERSONAL FINANCE</span><h2>{saved ? 'Your saved plan' : 'Your money, clearly'}</h2></div>
      {!saved && <button type="button" className="finance-approve-button" disabled={!canPersist} onClick={onApprove}><Save size={14} /> Approve and save</button>}
      {saved && <span className="finance-approved-label"><Check size={14} /> Approved</span>}
    </header>
    <p className="finance-data-note">Based only on amounts you shared. No bank data or transaction history is connected.</p>
    {analysis.savingsShortfall > 0 && <p className="finance-alert" role="status">Your stated savings target is {money(analysis.savingsShortfall)} above the amount left after listed expenses. The target has not been changed.</p>}
    {analysis.projectedSavings < 0 && <p className="finance-alert" role="alert">Listed monthly expenses exceed income by {money(-analysis.projectedSavings)}. This estimate excludes unlisted costs.</p>}

    <details className="finance-section" open>
      <summary>Monthly overview</summary>
      <div className="finance-overview-grid">
        <Metric label="Income" amount={analysis.monthlyIncome} />
        <Metric label="Expenses" amount={analysis.monthlyExpenditure} />
        <Metric label="EMIs / debt" amount={analysis.emiCommitments} />
        <Metric label="Savings target" amount={analysis.desiredMonthlySavings} />
        <Metric label="Projected after listed costs" amount={analysis.projectedSavings} />
        <Metric label="Left after target" amount={analysis.remainingDisposableBalance} />
      </div>
      <small className="finance-muted">Projected savings means income minus listed recurring expenses, before unlisted spending. Income frequency and weekly amounts are normalised monthly.</small>
    </details>

    <details className="finance-section">
      <summary>Income and expenses ({plan.details.items.length})</summary>
      <div className="finance-record-list">{plan.details.items.map((item) => <FinanceItemEditor key={item.id} item={item} editable={!saved} onUpdate={(updates) => onEditItem(item.id, updates)} />)}</div>
      {analysis.oneTimeItems.length > 0 && <p className="finance-muted">One-time amounts are excluded from monthly recurring totals.</p>}
      {analysis.estimatedItemIds.length > 0 && <p className="finance-muted">Items marked estimate came from approximate wording.</p>}
    </details>

    <details className="finance-section">
      <summary>Expense breakdown</summary>
      {analysis.expenseCategories.length ? <div className="finance-category-list">{analysis.expenseCategories.map((category) => <div className="finance-category" key={category.category}>
        <span><strong>{category.category}</strong><small>{category.percentage.toFixed(1)}%{category.estimated ? ' · estimate' : ''}</small></span><strong>{money(category.monthlyAmount)} / month</strong>
      </div>)}</div> : <p className="finance-muted">No recurring expenses were supplied.</p>}
    </details>

    <details className="finance-section">
      <summary>Savings analysis</summary>
      <div className="finance-savings-copy"><p>Target: <strong>{money(analysis.desiredMonthlySavings)} / month</strong></p>
        <p>Projected after listed expenses: <strong>{money(analysis.projectedSavings)}</strong></p>
        <p>Target is <strong>{analysis.savingsPercentage.toFixed(1)}%</strong> of monthly income; projected capacity is <strong>{analysis.projectedSavingsPercentage.toFixed(1)}%</strong>.</p>
        {plan.details.existingSavings !== null && <p>Existing savings you reported: <strong>{money(plan.details.existingSavings)}</strong> (not included as monthly income).</p>}
      </div>
      {!saved && <div className="finance-goal-edit"><button type="button" className="finance-text-button" onClick={() => setGoalEditing(!goalEditing)}><Pencil size={12} /> Edit savings target</button>
        {goalEditing && <div className="finance-goal-inputs"><input aria-label="Savings target amount" type="number" min="0" value={goalAmount} onChange={(event) => setGoalAmount(Number(event.target.value))} />
          <select aria-label="Savings target period" value={goalFrequency} onChange={(event) => setGoalFrequency(event.target.value as FinanceFrequency)}>{frequencies.filter((frequency) => frequency !== 'daily' && frequency !== 'one-time').map((frequency) => <option value={frequency} key={frequency}>{frequency}</option>)}</select>
          <button type="button" className="finance-mini-action" onClick={() => { onEditGoal(goalAmount, goalFrequency); setGoalEditing(false) }}>Apply</button></div>}
      </div>}
    </details>

    <details className="finance-section">
      <summary>Seven-day action plan</summary>
      {plan.details.weeklyCommitments.length > 0 && <p className="finance-muted">Schedule context: {plan.details.weeklyCommitments.join(' · ')}. No clock times are added unless you supplied them.</p>}
      {plan.details.availableWeeklyHours !== null && <p className="finance-muted">You reported {plan.details.availableWeeklyHours} hours a week for personal tasks; actions remain flexible blocks.</p>}
      <FinanceWeek plan={plan} editable={!saved} onEdit={onEditAction} onRemove={onRemoveAction} onAdd={onAddAction} onScheduleReminder={onScheduleReminder} reminderAvailable={reminderAvailable} />
      {!saved && <button type="button" className="finance-text-button" onClick={onRegenerate}><RotateCcw size={13} /> Regenerate action plan</button>}
    </details>
    {!saved && <p className="finance-approval-note">Review the figures and actions. Nothing is saved until you approve.</p>}
  </section>
}

function Metric({ label, amount }: { label: string; amount: number }) {
  return <div className="finance-metric"><span>{label}</span><strong>{money(amount)}</strong></div>
}

export function ProfessionalPlanner({
  savedPlan,
  canPersist,
  storageError,
  reminderAvailable,
  onApprove,
  onScheduleReminder,
}: {
  savedPlan: ProfessionalFinancePlan | null
  canPersist: boolean
  storageError: string | null
  reminderAvailable: boolean
  onApprove: (plan: ProfessionalFinancePlan) => boolean
  onScheduleReminder: (reminder: FinanceReminderCandidate) => Promise<NativeReminderResult>
}) {
  const [messages, setMessages] = useState<string[]>([])
  const [input, setInput] = useState('')
  const [draft, setDraft] = useState<ProfessionalFinancePlan | null>(null)
  const [notice, setNotice] = useState('')
  const lastGeneratedSignature = useRef<string | null>(null)
  const keyboardTimer = useRef<number | null>(null)
  const understanding = useMemo(() => understandProfessionalPlannerConversation(messages, input), [messages, input])

  useEffect(() => {
    if (!understanding.plan) return
    const signature = JSON.stringify(understanding.details)
    if (signature === lastGeneratedSignature.current) return
    lastGeneratedSignature.current = signature
    setDraft(understanding.plan)
    setNotice('A draft is ready. It is not saved until you approve it.')
  }, [understanding])

  useEffect(() => () => {
    if (keyboardTimer.current !== null) window.clearTimeout(keyboardTimer.current)
    document.documentElement.classList.remove('planner-keyboard-open')
  }, [])

  function focusComposer() {
    if (keyboardTimer.current !== null) window.clearTimeout(keyboardTimer.current)
    document.documentElement.classList.add('planner-keyboard-open')
  }

  function blurComposer() {
    if (keyboardTimer.current !== null) window.clearTimeout(keyboardTimer.current)
    keyboardTimer.current = window.setTimeout(() => {
      document.documentElement.classList.remove('planner-keyboard-open')
      keyboardTimer.current = null
    }, 250)
  }

  function sendMessage() {
    const message = input.trim()
    if (!message) return
    const nextMessages = [...messages, message]
    const result = understandProfessionalPlannerConversation(nextMessages)
    setMessages(nextMessages)
    setInput('')
    if (!result.plan) setDraft(null)
    else {
      const signature = JSON.stringify(result.details)
      if (signature !== lastGeneratedSignature.current) {
        lastGeneratedSignature.current = signature
        setDraft(result.plan)
      }
    }
  }

  function applyItemEdit(id: string, updates: Partial<Pick<FinanceItem, 'amount' | 'frequency' | 'estimated'>>) {
    if (!draft) return
    try { setDraft(editFinanceItem(draft, id, updates)); setNotice('Budget updated. Review before saving.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'That budget edit is invalid.') }
  }

  function applyGoalEdit(amount: number, frequency: FinanceFrequency) {
    if (!draft) return
    try { setDraft(editSavingsGoal(draft, amount, frequency as 'weekly' | 'monthly' | 'annual')); setNotice('Savings target updated; the target was not silently changed.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'That savings target is invalid.') }
  }

  function applyActionEdit(date: string, id: string, updates: Partial<Pick<FinanceAction, 'title' | 'detail'>>) {
    if (!draft) return
    try { setDraft(editFinanceAction(draft, date, id, updates)); setNotice('Weekly action updated.') }
    catch (error) { setNotice(error instanceof Error ? error.message : 'That action could not be updated.') }
  }

  function removeAction(date: string, id: string) {
    if (!draft) return
    setDraft(removeFinanceAction(draft, date, id))
    setNotice('Weekly action removed from the draft.')
  }

  function addAction(date: string) {
    if (!draft) return
    setDraft(addFinanceAction(draft, date))
    setNotice('Weekly action added to the draft.')
  }

  function regenerate() {
    if (!understanding.plan) return
    setDraft(understanding.plan)
    setNotice('A fresh action plan is ready.')
  }

  function approve() {
    if (!draft) return
    const plan = { ...draft, approvedAt: new Date().toISOString() }
    if (!onApprove(plan)) { setNotice('The plan was not saved. Check local device storage and try again.'); return }
    setMessages([]); setInput(''); setDraft(null); lastGeneratedSignature.current = null
    setNotice('Approved and saved on this device.')
  }

  function editSaved() {
    if (!savedPlan) return
    setDraft({ ...savedPlan, approvedAt: undefined })
    setNotice('Editing a copy. Your saved version stays unchanged until you approve this one.')
  }

  return <section className="screen inner-screen professional-planner-screen" aria-labelledby="professional-planner-title">
    <div className="professional-planner-heading"><div><span className="micro-label">SHIVORA FINANCE</span><h1 id="professional-planner-title">Let's make a plan<span className="period">.</span></h1></div><WalletCards size={20} aria-hidden="true" /></div>
    <p className="professional-planner-subtitle">Your numbers, organised around your life.</p>

    {savedPlan && !draft && <details className="finance-saved-summary">
      <summary><span><Check size={14} /> Saved finance plan</span><span>{money(savedPlan.analysis.monthlyIncome)} income / month</span></summary>
      <FinanceResult plan={savedPlan} saved canPersist={canPersist} onEditItem={() => undefined} onEditGoal={() => undefined} onEditAction={() => undefined} onRemoveAction={() => undefined} onAddAction={() => undefined} reminderAvailable={reminderAvailable} onScheduleReminder={onScheduleReminder} />
      <button type="button" className="finance-text-button" onClick={editSaved}>Edit saved plan</button>
    </details>}

    <section className="professional-chat" aria-label="Personal finance conversation">
      <div className="professional-chat-log" aria-live="polite">
        {messages.map((message, index) => <p className="professional-user-bubble" key={`${index}-${message}`}>{message}</p>)}
        {understanding.followUp ? <p className="professional-assistant-bubble">{understanding.followUp}</p>
          : understanding.plan ? <p className="professional-assistant-bubble">I have enough to prepare a monthly view and a flexible week. Your draft is below.</p>
            : messages.length === 0 && !input.trim() ? <p className="professional-assistant-bubble">Tell me what comes in, what goes out and what you want to prioritise.</p> : null}
        {understanding.validationMessage && <p className="professional-assistant-bubble">{understanding.validationMessage}</p>}
      </div>
      <div className="professional-understood" aria-label="Details understood so far">
        {understanding.details.items.map((item) => <span className="professional-chip" key={item.id}>{item.label}: {money(item.amount)}{item.frequency ? ` / ${item.frequency}` : ' / period?'}</span>)}
        {understanding.details.savingsGoal && <span className="professional-chip professional-chip-teal">Save {money(understanding.details.savingsGoal.amount)}{understanding.details.savingsGoal.frequency ? ` / ${understanding.details.savingsGoal.frequency}` : ' / period?'}</span>}
        {understanding.details.existingSavings !== null && <span className="professional-chip">Existing savings: {money(understanding.details.existingSavings)}</span>}
        {understanding.details.payday && <span className="professional-chip">Payday: {understanding.details.payday}</span>}
        {understanding.details.availableWeeklyHours !== null && <span className="professional-chip">{understanding.details.availableWeeklyHours} h/week for personal tasks</span>}
      </div>
      <div className="professional-composer">
        <label htmlFor="professional-finance-input">Talk or type</label>
        <textarea id="professional-finance-input" rows={3} value={input} onChange={(event) => setInput(event.target.value)} onFocus={focusComposer} onBlur={blurComposer}
          placeholder="I earn... My rent is... I want to save..." />
        <div className="professional-composer-footer"><span>Tap the keyboard mic to dictate with Wispr Flow.</span>
          <button type="button" aria-label="Send message" disabled={!input.trim()} onClick={sendMessage}><ArrowUp size={17} /></button></div>
      </div>
    </section>

    {draft && <FinanceResult plan={draft} saved={false} canPersist={canPersist} onApprove={approve} onEditItem={applyItemEdit} onEditGoal={applyGoalEdit}
      onEditAction={applyActionEdit} onRemoveAction={removeAction} onAddAction={addAction} onRegenerate={regenerate}
      reminderAvailable={reminderAvailable} onScheduleReminder={onScheduleReminder} />}
    {(notice || storageError || !canPersist) && <p className="finance-notice" role="status">{storageError ?? (!canPersist ? 'Local storage is unavailable, so this plan cannot be saved.' : notice)}</p>}
  </section>
}
