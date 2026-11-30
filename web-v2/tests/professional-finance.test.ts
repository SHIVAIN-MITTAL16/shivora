import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addFinanceAction,
  calculateProfessionalFinance,
  createProfessionalFinancePlan,
  editFinanceAction,
  editFinanceItem,
  normalizeMonthly,
  parseMoneyAmount,
  parseProfessionalFinanceMessages,
  PROFESSIONAL_FINANCE_STORAGE_KEY,
  readApprovedProfessionalPlan,
  removeFinanceAction,
  understandProfessionalPlannerConversation,
  writeApprovedProfessionalPlan,
  type FinanceStorage,
} from '../src/intelligence/professional-finance.ts'

const now = new Date(2026, 10, 30, 12)

test('understands English and Hinglish INR amounts and income period', () => {
  assert.equal(parseMoneyAmount('₹65,000'), 65000)
  assert.equal(parseMoneyAmount('Rs 5k'), 5000)
  assert.equal(parseMoneyAmount('1 lakh'), 100000)
  const details = parseProfessionalFinanceMessages(['Meri salary ₹65,000 monthly hai, rent 15,000 per month hai.'], now)
  assert.equal(details.items.find((item) => item.kind === 'income')?.amount, 65000)
  assert.equal(details.items.find((item) => item.category === 'Rent')?.amount, 15000)
})

test('normalises monthly, weekly and annual amounts and keeps one-time separate', () => {
  assert.equal(normalizeMonthly(1200, 'monthly'), 1200)
  assert.equal(normalizeMonthly(1200, 'weekly'), 1200 * 52 / 12)
  assert.equal(normalizeMonthly(1200, 'annual'), 100)
  assert.equal(normalizeMonthly(1200, 'one-time'), 0)
  const details = parseProfessionalFinanceMessages(['Income 60000 monthly, rent 12000 monthly, laptop 30000 one-time, save 10000 monthly.'], now)
  assert.equal(details.items.find((item) => item.sourceText.includes('laptop'))?.frequency, 'one-time')
})

test('asks one missing essential question and preserves details across replies', () => {
  const initial = understandProfessionalPlannerConversation([], 'I earn ₹60,000 monthly and rent is ₹15,000 monthly.', now)
  assert.match(initial.followUp ?? '', /save/i)
  const next = understandProfessionalPlannerConversation([
    'I earn ₹60,000 monthly and rent is ₹15,000 monthly.',
    'I want to save ₹10,000 monthly.',
  ], '', now)
  assert.equal(next.followUp, null)
  assert.equal(next.plan?.analysis.monthlyIncome, 60000)
  assert.equal(next.plan?.analysis.fixedExpenses, 15000)
})

test('calculates honest shortfall and negative disposable balance without altering target', () => {
  const details = parseProfessionalFinanceMessages(['Salary ₹40,000 monthly, rent ₹25,000 monthly, EMI ₹20,000 monthly, save ₹15,000 monthly.'], now)
  const analysis = calculateProfessionalFinance(details)
  assert.equal(analysis.monthlyExpenditure, 45000)
  assert.equal(analysis.projectedSavings, -5000)
  assert.equal(analysis.desiredMonthlySavings, 15000)
  assert.equal(analysis.savingsShortfall, 20000)
  assert.equal(analysis.remainingDisposableBalance, -20000)
})

test('supports corrections and editable weekly actions with regenerated calculations', () => {
  const details = parseProfessionalFinanceMessages([
    'Salary ₹60,000 monthly, rent ₹15,000 monthly, save ₹10,000 monthly.',
    'Actually rent is ₹16,000 monthly.',
  ], now)
  assert.equal(details.items.find((item) => item.category === 'Rent')?.amount, 16000)
  const plan = createProfessionalFinancePlan(details, now)
  const edited = editFinanceItem(plan, 'fixed:rent', { amount: 17000 })
  assert.equal(edited.analysis.fixedExpenses, 17000)
  const day = edited.week[0]
  const withAction = addFinanceAction(edited, day.date)
  const custom = withAction.week[0].actions.find((action) => action.title === 'New weekly action')!
  const changed = editFinanceAction(withAction, day.date, custom.id, { title: 'Review bills' })
  assert.ok(changed.week[0].actions.some((action) => action.title === 'Review bills'))
  const removed = removeFinanceAction(changed, day.date, custom.id)
  assert.ok(!removed.week[0].actions.some((action) => action.id === custom.id))
})

test('only approved plans persist locally and approved plan survives a read', () => {
  const details = parseProfessionalFinanceMessages(['Salary ₹60,000 monthly, rent ₹15,000 monthly, save ₹10,000 monthly.'], now)
  const plan = createProfessionalFinancePlan(details, now)
  const values = new Map<string, string>()
  const store: FinanceStorage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value) } }
  assert.equal(writeApprovedProfessionalPlan(plan, store).ok, false)
  assert.equal(values.has(PROFESSIONAL_FINANCE_STORAGE_KEY), false)
  const approved = { ...plan, approvedAt: now.toISOString() }
  assert.equal(writeApprovedProfessionalPlan(approved, store).ok, true)
  assert.equal(readApprovedProfessionalPlan(store).plan?.approvedAt, approved.approvedAt)
})

test('weekly plan uses only given bill dates and provides no clock schedule without a time', () => {
  const details = parseProfessionalFinanceMessages(['Salary 60000 monthly, rent 15000 monthly due 2026-12-02, savings target 10000 monthly.'], now)
  const plan = createProfessionalFinancePlan(details, now)
  const bill = plan.week.flatMap((day) => day.actions).find((action) => action.kind === 'bill')
  assert.ok(bill)
  assert.equal(bill?.reminder, undefined)
  assert.equal(plan.week.flatMap((day) => day.actions).some((action) => action.kind === 'commitment'), false)
})

test('does not assign a commitment to invented days or times', () => {
  const details = parseProfessionalFinanceMessages(['Salary 60000 monthly, rent 15000 monthly, save 10000 monthly. I work from home.'], now)
  const plan = createProfessionalFinancePlan(details, now)
  assert.equal(plan.week.flatMap((day) => day.actions).filter((action) => action.kind === 'commitment').length, 0)
  assert.ok(plan.details.weeklyCommitments.some((commitment) => commitment.includes('work from home')))
})

test('bill reminder candidates require both a user-provided deadline and time', () => {
  const details = parseProfessionalFinanceMessages(['Salary 60000 monthly, rent 15000 monthly due 2026-12-02 at 9 AM, no savings goal.'], now)
  const plan = createProfessionalFinancePlan(details, now)
  const bill = plan.week.flatMap((day) => day.actions).find((action) => action.kind === 'bill')
  assert.equal(bill?.reminder?.dueDate, '2026-12-02')
  assert.equal(bill?.reminder?.timeText, '9:00 AM')
})
