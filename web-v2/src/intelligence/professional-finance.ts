export type FinanceFrequency = 'daily' | 'weekly' | 'monthly' | 'annual' | 'one-time'
export type FinanceItemKind = 'income' | 'fixed' | 'variable' | 'debt'

export interface FinanceItem {
  id: string
  label: string
  category: string
  kind: FinanceItemKind
  amount: number
  frequency: FinanceFrequency | null
  estimated: boolean
  dueDate?: string
  dueDay?: number
  dueTime?: string
  sourceText: string
}

export interface SavingsGoal {
  amount: number
  frequency: Exclude<FinanceFrequency, 'daily' | 'one-time'> | null
  estimated: boolean
}

export interface FinanceDetails {
  items: FinanceItem[]
  savingsGoal: SavingsGoal | null
  existingSavings: number | null
  payday: string | null
  weeklyCommitments: string[]
  availableWeeklyHours: number | null
  priorities: string[]
  explicitNoSavingsGoal: boolean
}

export interface FinanceCategoryTotal {
  category: string
  monthlyAmount: number
  percentage: number
  estimated: boolean
}

export interface FinanceAnalysis {
  monthlyIncome: number
  fixedExpenses: number
  variableExpenses: number
  emiCommitments: number
  monthlyExpenditure: number
  desiredMonthlySavings: number
  projectedSavings: number
  remainingDisposableBalance: number
  savingsPercentage: number
  projectedSavingsPercentage: number
  savingsShortfall: number
  expenseCategories: FinanceCategoryTotal[]
  estimatedItemIds: string[]
  oneTimeItems: FinanceItem[]
}

export interface FinanceReminderCandidate {
  id: string
  title: string
  dueDate: string
  timeText: string
}

export type FinanceActionKind = 'bill' | 'saving' | 'spending' | 'review' | 'commitment'

export interface FinanceAction {
  id: string
  date: string
  title: string
  detail: string
  kind: FinanceActionKind
  amount?: number
  reminder?: FinanceReminderCandidate
  sourceItemId?: string
}

export interface FinanceDay {
  date: string
  actions: FinanceAction[]
}

export interface ProfessionalFinancePlan {
  details: FinanceDetails
  analysis: FinanceAnalysis
  week: FinanceDay[]
  generatedAt: string
  approvedAt?: string
}

export interface ProfessionalPlannerUnderstanding {
  details: FinanceDetails
  followUp: string | null
  validationMessage: string | null
  plan: ProfessionalFinancePlan | null
}

export type FinanceFrequencyResult = { ok: true; frequency: FinanceFrequency; monthlyAmount: number } | { ok: false; message: string }

export const emptyFinanceDetails = (): FinanceDetails => ({
  items: [], savingsGoal: null, existingSavings: null, payday: null,
  weeklyCommitments: [], availableWeeklyHours: null, priorities: [], explicitNoSavingsGoal: false,
})

const monthlyFactor: Record<FinanceFrequency, number> = {
  daily: 365 / 12,
  weekly: 52 / 12,
  monthly: 1,
  annual: 1 / 12,
  'one-time': 0,
}

export function normalizeMonthly(amount: number, frequency: FinanceFrequency): number {
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Amounts must be non-negative finite numbers.')
  return amount * monthlyFactor[frequency]
}

export function parseMoneyAmount(value: string): number | null {
  const normalized = value.trim().toLowerCase().replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '')
  const match = normalized.match(/^(\d+(?:\.\d+)?)(k|thousand|lakh|lac|rupees?)?$/i)
  if (!match) return null
  const amount = Number(match[1])
  const scale = match[2]?.toLowerCase()
  const total = amount * (scale === 'k' || scale === 'thousand' ? 1000 : scale === 'lakh' || scale === 'lac' ? 100000 : 1)
  return Number.isSafeInteger(Math.round(total)) && total >= 0 ? total : null
}

function getFrequency(text: string): FinanceFrequency | null {
  if (/\b(?:one[- ]time|once|single[- ]time|one baar|ek baar|this time only)\b/i.test(text)) return 'one-time'
  if (/\b(?:annual(?:ly)?|yearly|per year|a year|every year|saalana)\b/i.test(text)) return 'annual'
  if (/\b(?:weekly|per week|a week|each week|every week|haft(?:a|e)|saptah)\b/i.test(text)) return 'weekly'
  if (/\b(?:daily|per day|a day|each day|every day|roz|har din)\b/i.test(text)) return 'daily'
  if (/\b(?:monthly|per month|a month|each month|every month|mahine|mahina)\b/i.test(text)) return 'monthly'
  return null
}

function localDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function parseCalendarDate(text: string, now: Date): string | undefined {
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1]
  if (iso && isValidDate(iso)) return iso
  const numeric = text.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/)
  if (numeric) {
    const date = new Date(Number(numeric[3]), Number(numeric[2]) - 1, Number(numeric[1]))
    if (date.getFullYear() === Number(numeric[3]) && date.getMonth() === Number(numeric[2]) - 1 && date.getDate() === Number(numeric[1])) return localDateString(date)
  }
  const months: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }
  const named = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{4})\b/i)
    ?? text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i)
  if (named) {
    const day = Number(/^\d/.test(named[1]) ? named[1] : named[2])
    const monthText = /^\d/.test(named[1]) ? named[2] : named[1]
    const year = Number(named[3])
    const month = months[monthText.toLowerCase().slice(0, 3)]
    const date = new Date(year, month, day)
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) return localDateString(date)
  }
  if (/\btomorrow\b|\bkal\b/i.test(text)) return localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  const relative = text.match(/\b(?:in|within|after)\s+(\d+)\s+(days?|weeks?)\b/i)
  if (relative) return localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(relative[1]) * (/week/i.test(relative[2]) ? 7 : 1)))
  return undefined
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00`)
  return !Number.isNaN(date.getTime()) && localDateString(date) === value
}

function identifyItem(segment: string): { kind: FinanceItemKind; label: string; category: string } {
  const text = segment.toLowerCase()
  if (/\b(?:save|saving|savings goal|savings target|put aside|set aside)\b/.test(text)) return { kind: 'fixed', label: 'Savings target', category: 'Savings' }
  if (/\b(?:existing savings|already saved|savings balance)\b/.test(text)) return { kind: 'fixed', label: 'Existing savings', category: 'Savings' }
  if (/\b(?:emi|loan payment|debt payment|installment|instalment)\b/.test(text)) return { kind: 'debt', label: 'EMI / debt', category: 'Debt' }
  if (/\b(?:salary|income|earn(?:ing)?|wage|paycheck|freelance income|business income|pension|bonus)\b/.test(text)) {
    const label = /freelanc/.test(text) ? 'Freelance income' : /business/.test(text) ? 'Business income' : /pension/.test(text) ? 'Pension' : /bonus/.test(text) ? 'Bonus' : /salary|paycheck|wage/.test(text) ? 'Salary' : 'Other income'
    return { kind: 'income', label, category: 'Income' }
  }
  const categories: Array<[RegExp, string]> = [
    [/\brent\b|\bhousing\b/, 'Rent'], [/\bgrocer(?:y|ies)\b|\bfood shopping\b/, 'Groceries'],
    [/\btransport\b|\bcommut(?:e|ing)\b|\bfuel\b|\btravel\b/, 'Transport'], [/\bsubscription\w*\b/, 'Subscriptions'],
    [/\binsurance\b/, 'Insurance'], [/\butilit(?:y|ies)\b|\belectric(?:ity)?\b|\bwater bill\b/, 'Utilities'],
    [/\bphone\b|\binternet\b|\bmobile bill\b/, 'Phone / internet'], [/\bmedical\b|\bhealth\b|\bmedicine\b/, 'Health'],
    [/\bchildcare\b|\bschool fees?\b|\beducation\b/, 'Education'], [/\bdining\b|\brestaurant\w*\b|\btakeaway\b/, 'Dining'],
  ]
  const category = categories.find(([expression]) => expression.test(text))?.[1]
  const label = category ?? segment.replace(/(?:₹|rs\.?\s*)\s*.+$/i, '').replace(/\b\d[\d,.]*(?:\s*(?:k|thousand|lakh|lac))?\b/gi, '').replace(/\b(?:one[- ]time|once|ek baar|one baar|weekly|monthly|annual(?:ly)?|yearly|daily|per\s+(?:week|month|year|day))\b/gi, '').replace(/\b(?:my|the|a|an|also|i spend|i pay|around|about|approximately|approx)\b/gi, '').trim().replace(/\s+/g, ' ')
  const cleanLabel = label.length > 50 ? label.slice(0, 50).trim() : label
  const finalLabel = cleanLabel || 'Uncategorised expense'
  const kind: FinanceItemKind = /\b(?:fixed|rent|housing|insurance|subscription|emi|loan|installment|instalment)\b/i.test(`${text} ${finalLabel}`) ? 'fixed' : 'variable'
  return { kind, label: finalLabel, category: category ?? finalLabel }
}

function parseDueDay(text: string): number | undefined {
  const match = text.match(/\bdue\s+(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b/i)
  const day = Number(match?.[1])
  return day >= 1 && day <= 31 ? day : undefined
}

function parseDueTime(text: string): string | undefined {
  const match = text.match(/\b(?:at|by)\s+(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b/i)
  return match ? `${match[1]}:${match[2] ?? '00'} ${match[3].toUpperCase()}` : undefined
}

function itemId(item: Pick<FinanceItem, 'kind' | 'label'>) {
  return `${item.kind}:${item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
}

function allMoneyMatches(text: string): Array<{ start: number; end: number; raw: string; amount: number }> {
  const expression = /(?:₹|rs\.?\s*)\s*(\d[\d,]*(?:\.\d+)?\s*(?:k|thousand|lakh|lac)?|\d+(?:\.\d+)?\s*(?:rupees?))|\b(\d+(?:\.\d+)?\s*(?:k|thousand|lakh|lac|rupees?))\b/gi
  const matches: Array<{ start: number; end: number; raw: string; amount: number }> = []
  for (const match of text.matchAll(expression)) {
    const raw = match[1] ?? match[2]
    const amount = parseMoneyAmount(raw)
    if (amount !== null && match.index !== undefined) matches.push({ start: match.index, end: match.index + match[0].length, raw: match[0], amount })
  }
  // A generic one-off purchase (for example, "laptop 30,000 one-time") has
  // no known category keyword; capture it only when the period is explicit.
  const oneTime = /\b([a-z][a-z\s/-]{1,34}?)\s+(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)\s*(?:one[- ]time|once|ek baar|one baar)\b/gi
  for (const match of text.matchAll(oneTime)) {
    const amount = parseMoneyAmount(match[2])
    if (amount === null || match.index === undefined) continue
    const raw = match[2]
    const end = match.index + match[0].length
    const start = end - match[0].length + match[0].lastIndexOf(raw)
    if (matches.some((existing) => start < existing.end && end > existing.start)) continue
    matches.push({ start, end: start + raw.length, raw, amount })
  }
  const contextual = /\b(?:salary|income|earn(?:ing)?|rent|grocer(?:y|ies)|transport|commut(?:e|ing)|fuel|subscription\w*|insurance|utilit(?:y|ies)|emi|loan|debt|bill|expense|spend|savings?|saving|save)\b[^.!?\n]{0,45}?\b(\d{1,3}(?:,\d{3})+|\d{2,9})(?:\.\d+)?\b/gi
  for (const match of text.matchAll(contextual)) {
    const raw = match[1]
    const amount = parseMoneyAmount(raw)
    if (amount === null || match.index === undefined || /^20\d{2}$/.test(raw)) continue
    const end = match.index + match[0].length
    const start = end - raw.length
    if (matches.some((existing) => start < existing.end && end > existing.start)) continue
    matches.push({ start, end, raw, amount })
  }
  matches.sort((a, b) => a.start - b.start)
  return matches
}

function segmentAt(text: string, start: number, end: number): string {
  let left = start
  let right = end
  while (left > 0 && !/[\n,;.!?]/.test(text[left - 1])) left--
  while (right < text.length && !/[\n,;.!?]/.test(text[right])) right++
  return text.slice(left, right).trim()
}

function mergeItem(items: FinanceItem[], next: FinanceItem): FinanceItem[] {
  const id = itemId(next)
  const previous = items.find((item) => item.id === id)
  const merged = { ...previous, ...next, frequency: next.frequency ?? previous?.frequency ?? null, dueDate: next.dueDate ?? previous?.dueDate, dueDay: next.dueDay ?? previous?.dueDay, dueTime: next.dueTime ?? previous?.dueTime }
  return previous ? items.map((item) => item.id === id ? merged : item) : [...items, merged]
}

function parseBareFrequency(text: string): FinanceFrequency | null {
  if (allMoneyMatches(text).length) return null
  return getFrequency(text)
}

export function parseProfessionalFinanceMessages(messages: string[], now = new Date()): FinanceDetails {
  const details = emptyFinanceDetails()
  for (const message of messages) {
    const matches = allMoneyMatches(message)
    for (const match of matches) {
      const segment = segmentAt(message, match.start, match.end)
      const identified = identifyItem(segment)
      const frequency = getFrequency(segment)
      const estimated = /\b(?:about|around|roughly|approximately|approx|lagbhag|karib)\b/i.test(segment)
      const dateText = segment.match(/\b(?:due|deadline|pay|on)\b[\s\w,/-]*/i)?.[0] ?? ''
      const dueDate = parseCalendarDate(dateText, now) ?? parseCalendarDate(segment, now)
      const dueDay = parseDueDay(segment)
      const dueTime = parseDueTime(segment)
      if (/\b(?:existing savings|already saved|savings balance)\b/i.test(segment)) {
        details.existingSavings = match.amount
        continue
      }
      if (identified.label === 'Savings target') {
        details.savingsGoal = { amount: match.amount, frequency: (frequency === 'daily' || frequency === 'one-time' ? null : frequency) ?? details.savingsGoal?.frequency ?? null, estimated }
        details.explicitNoSavingsGoal = false
        continue
      }
      const candidate: FinanceItem = {
        ...identified,
        id: '', amount: match.amount, frequency, estimated, sourceText: segment,
        ...(dueDate && /\b(?:due|deadline|bill|payment)\b/i.test(segment) ? { dueDate } : {}),
        ...(dueDay ? { dueDay } : {}), ...(dueTime ? { dueTime } : {}),
      }
      candidate.id = itemId(candidate)
      details.items = mergeItem(details.items, candidate)
    }

    const bareFrequency = parseBareFrequency(message)
    if (bareFrequency) {
      const namedItem = details.items.find((item) => message.toLowerCase().includes(item.label.toLowerCase()))
      const unresolved = details.items.filter((item) => item.frequency === null)
      if (namedItem?.frequency === null) {
        details.items = details.items.map((item) => item.id === namedItem.id ? { ...item, frequency: bareFrequency } : item)
      } else if (/\b(?:all|those|these|both|everything|they|listed expenses)\b/i.test(message)) {
        details.items = details.items.map((item) => item.frequency === null ? { ...item, frequency: bareFrequency } : item)
      } else if (unresolved.length) {
        const first = unresolved[0]
        details.items = details.items.map((item) => item.id === first.id ? { ...item, frequency: bareFrequency } : item)
      } else if (details.savingsGoal?.frequency === null) {
        details.savingsGoal = { ...details.savingsGoal, frequency: bareFrequency === 'one-time' || bareFrequency === 'daily' ? null : bareFrequency }
      }
    }

    if (/\b(?:no savings goal|not saving|no target to save|don't want to save)\b/i.test(message)) {
      details.savingsGoal = { amount: 0, frequency: 'monthly', estimated: false }
      details.explicitNoSavingsGoal = true
    }
    const existing = allMoneyMatches(message).find((match) => /\b(?:existing savings|already saved|savings balance)\b/i.test(segmentAt(message, match.start, match.end)))
    if (existing) details.existingSavings = existing.amount

    const payday = message.match(/\b(?:payday\s*(?:(?:is|on|around)\s*)?|salary\s+(?:comes|arrives|is paid)\s+(?:on\s*)?|(?:i am\s+)?paid\s+(?:on|every month on)\s*|receive salary\s+on\s*)(\d{1,2})(?:st|nd|rd|th)?\b/i)
    if (payday) details.payday = payday[1]
    const timeAvailable = message.match(/\b(\d+(?:\.\d+)?)\s*hours?\s*(?:a|per|each|every)?\s*week\b|\b(\d+(?:\.\d+)?)\s*hours?\s*weekly\b/i)
    if (timeAvailable) details.availableWeeklyHours = Number(timeAvailable[1] ?? timeAvailable[2])
    const scheduleClauses = message.split(/[.!?\n]+/).map((clause) => clause.trim()).filter((clause) => clause && /\b(?:work|shift|office|meeting|appointment|commitment|class)\b/i.test(clause))
    for (const clause of scheduleClauses) if (!details.weeklyCommitments.includes(clause)) details.weeklyCommitments.push(clause)
    const priorityMatches = [...message.matchAll(/\b(?:i prefer|my priority is|priorit(?:y|ise|ize)|i want to focus on)\s+([^.!?\n]+)/gi)]
    for (const match of priorityMatches) if (match[1] && !details.priorities.includes(match[1].trim())) details.priorities.push(match[1].trim())
    const noMoney = matches.length === 0
    if (noMoney) {
      const bareAmount = message.match(/\b(?:save|saving|put aside|set aside)\s+(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?\s*(?:k|thousand|lakh|lac|rupees?))\b/i)
      if (bareAmount) {
        const amount = parseMoneyAmount(bareAmount[1])
        const frequency = getFrequency(message)
        if (amount !== null) details.savingsGoal = { amount, frequency: frequency === 'daily' || frequency === 'one-time' ? null : frequency, estimated: /about|around|roughly|approx/i.test(message) }
      }
    }
  }
  return details
}

function nextFollowUp(details: FinanceDetails): string | null {
  if (!details.items.some((item) => item.kind === 'income')) return 'What income should I include, and how often does it arrive?'
  const unresolvedIncome = details.items.find((item) => item.kind === 'income' && !item.frequency)
  if (unresolvedIncome) return `How often does your ${unresolvedIncome.label.toLowerCase()} arrive: weekly, monthly or annually?`
  if (!details.items.some((item) => item.kind !== 'income')) return 'Which expenses or EMI payments should I include, and how often are they paid?'
  const unresolvedExpense = details.items.find((item) => item.kind !== 'income' && !item.frequency)
  if (unresolvedExpense) return `Is ${unresolvedExpense.label} monthly, weekly, annual or one-time?`
  if (details.items.some((item) => item.kind !== 'income' && /uncategorised expense/i.test(item.label))) return 'What is that expense for?'
  if (!details.savingsGoal) return 'How much would you like to save, and over what period? You can also say you have no savings target.'
  if (!details.savingsGoal.frequency) return `Is your ${formatRawMoney(details.savingsGoal.amount)} savings target monthly, weekly or annual?`
  return null
}

export function formatRawMoney(value: number) { return `INR ${Math.round(value).toLocaleString('en-IN')}` }

export function understandProfessionalPlannerConversation(messages: string[], currentInput = '', now = new Date()): ProfessionalPlannerUnderstanding {
  const details = parseProfessionalFinanceMessages([...messages, currentInput].filter((message) => message.trim()), now)
  const followUp = nextFollowUp(details)
  const analysis = followUp ? null : calculateProfessionalFinance(details)
  return {
    details,
    followUp,
    validationMessage: analysis ? null : followUp ? null : 'The listed income and expenses could not be calculated. Please check the amounts and their periods.',
    plan: analysis ? createProfessionalFinancePlan(details, now) : null,
  }
}

export function calculateProfessionalFinance(details: FinanceDetails): FinanceAnalysis {
  const income = details.items.filter((item) => item.kind === 'income')
  const expenses = details.items.filter((item) => item.kind !== 'income')
  if ([...income, ...expenses].some((item) => item.frequency === null)) throw new Error('Every recurring amount needs an explicit frequency.')
  const monthly = (item: FinanceItem) => normalizeMonthly(item.amount, item.frequency!)
  const monthlyIncome = income.reduce((sum, item) => sum + monthly(item), 0)
  const fixedExpenses = expenses.filter((item) => item.kind === 'fixed').reduce((sum, item) => sum + monthly(item), 0)
  const variableExpenses = expenses.filter((item) => item.kind === 'variable').reduce((sum, item) => sum + monthly(item), 0)
  const emiCommitments = expenses.filter((item) => item.kind === 'debt').reduce((sum, item) => sum + monthly(item), 0)
  const monthlyExpenditure = fixedExpenses + variableExpenses + emiCommitments
  const desiredMonthlySavings = details.savingsGoal ? normalizeMonthly(details.savingsGoal.amount, details.savingsGoal.frequency!) : 0
  const projectedSavings = monthlyIncome - monthlyExpenditure
  const remainingDisposableBalance = projectedSavings - desiredMonthlySavings
  const categories = new Map<string, { monthlyAmount: number; estimated: boolean }>()
  for (const item of expenses) {
    const value = categories.get(item.category) ?? { monthlyAmount: 0, estimated: false }
    value.monthlyAmount += monthly(item)
    value.estimated ||= item.estimated
    categories.set(item.category, value)
  }
  const expenseCategories = [...categories.entries()].map(([category, value]) => ({
    category,
    monthlyAmount: value.monthlyAmount,
    percentage: monthlyExpenditure > 0 ? value.monthlyAmount / monthlyExpenditure * 100 : 0,
    estimated: value.estimated,
  })).sort((a, b) => b.monthlyAmount - a.monthlyAmount)
  return {
    monthlyIncome, fixedExpenses, variableExpenses, emiCommitments, monthlyExpenditure,
    desiredMonthlySavings, projectedSavings, remainingDisposableBalance,
    savingsPercentage: monthlyIncome > 0 ? desiredMonthlySavings / monthlyIncome * 100 : 0,
    projectedSavingsPercentage: monthlyIncome > 0 ? projectedSavings / monthlyIncome * 100 : 0,
    savingsShortfall: Math.max(0, desiredMonthlySavings - projectedSavings),
    expenseCategories,
    estimatedItemIds: details.items.filter((item) => item.estimated).map((item) => item.id),
    oneTimeItems: details.items.filter((item) => item.frequency === 'one-time'),
  }
}

function nextDueDate(item: FinanceItem, now: Date): string | undefined {
  if (item.dueDate) return item.dueDate
  if (!item.dueDay || item.frequency !== 'monthly') return undefined
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let date = new Date(today.getFullYear(), today.getMonth(), Math.min(item.dueDay, new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()))
  if (date < today) date = new Date(today.getFullYear(), today.getMonth() + 1, Math.min(item.dueDay, new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate()))
  return localDateString(date)
}

function buildFinanceWeek(details: FinanceDetails, analysis: FinanceAnalysis, now: Date): FinanceDay[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const week: FinanceDay[] = Array.from({ length: 7 }, (_, index) => ({ date: localDateString(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)), actions: [] }))
  const add = (dayIndex: number, action: Omit<FinanceAction, 'date'>) => {
    if (dayIndex < 0 || dayIndex > 6) return
    week[dayIndex].actions.push({ ...action, date: week[dayIndex].date })
  }
  for (const item of details.items.filter((candidate) => candidate.kind !== 'income')) {
    const dueDate = nextDueDate(item, start)
    if (!dueDate) continue
    const dayIndex = week.findIndex((day) => day.date === dueDate)
    if (dayIndex < 0) continue
    const title = `Bill due: ${item.label}`
    add(dayIndex, {
      id: `bill-${item.id}-${dueDate}`, title,
      detail: `${formatRawMoney(item.amount)}${item.frequency === 'one-time' ? ' one-time' : ` / ${item.frequency}`}.`,
      kind: 'bill', amount: item.amount, sourceItemId: item.id,
      ...(item.dueTime ? { reminder: { id: `finance-${item.id}-${dueDate}`, title: item.label, dueDate, timeText: item.dueTime } } : {}),
    })
  }
  if (details.savingsGoal && details.savingsGoal.amount > 0) {
    const affordable = analysis.projectedSavings >= analysis.desiredMonthlySavings
    add(0, {
      id: 'monthly-savings-action', title: affordable ? 'Set aside your savings target' : 'Review the savings gap',
      detail: affordable ? `Your stated target is ${formatRawMoney(details.savingsGoal.amount)} ${details.savingsGoal.frequency}.` : `Listed costs leave ${formatRawMoney(analysis.projectedSavings)} before savings; your target is ${formatRawMoney(analysis.desiredMonthlySavings)} per month.`,
      kind: 'saving', amount: details.savingsGoal.amount,
    })
  }
  if (analysis.variableExpenses > 0 && analysis.remainingDisposableBalance > 0) {
    const weeklyVariable = analysis.variableExpenses * 12 / 52
    const weeklyAfterTarget = analysis.remainingDisposableBalance * 12 / 52
    const amount = Math.min(weeklyVariable, weeklyAfterTarget)
    add(0, { id: 'weekly-variable-guide', title: 'Weekly variable-spending guide', detail: 'A guide from the variable expenses and savings goal you supplied; adjust it to real needs.', kind: 'spending', amount })
  }
  add(2, { id: 'midweek-review', title: 'Check this week against your plan', detail: 'Compare your own spending with the figures you provided.', kind: 'review' })
  add(6, { id: 'weekly-review', title: 'Review and update next week', detail: 'Refresh the plan with any amounts or commitments that changed.', kind: 'review' })
  for (const commitment of details.weeklyCommitments) {
    const days = weekdayIndices(commitment)
    // Keep undated commitments as context in the conversation/result note;
    // assigning them to every day would invent a schedule the user did not give.
    if (!days) continue
    for (let index = 0; index < 7; index++) {
      if (days.includes(new Date(`${week[index].date}T12:00:00`).getDay())) {
        add(index, { id: `commitment-${index}-${commitment.slice(0, 18)}`, title: 'Your stated commitment', detail: commitment, kind: 'commitment' })
      }
    }
  }
  return week
}

function weekdayIndices(text: string): number[] | null {
  if (/\bweekdays\b|\bmon(?:day)?\s*(?:-|to|through)\s*fri(?:day)?\b/i.test(text)) return [1, 2, 3, 4, 5]
  if (/\bweekends\b|\bsat(?:urday)?\s*(?:-|to|through)\s*sun(?:day)?\b/i.test(text)) return [0, 6]
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  const short = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
  const found = names.flatMap((name, index) => new RegExp(`\\b(?:${name}|${short[index]}(?:s)?)\\b`, 'i').test(text) ? [index] : [])
  return found.length ? found : null
}

export function createProfessionalFinancePlan(details: FinanceDetails, now = new Date()): ProfessionalFinancePlan {
  const followUp = nextFollowUp(details)
  if (followUp) throw new Error(followUp)
  const analysis = calculateProfessionalFinance(details)
  return { details, analysis, week: buildFinanceWeek(details, analysis, now), generatedAt: now.toISOString() }
}

export function editFinanceItem(plan: ProfessionalFinancePlan, id: string, updates: Partial<Pick<FinanceItem, 'amount' | 'frequency' | 'estimated'>>): ProfessionalFinancePlan {
  const items = plan.details.items.map((item) => item.id === id ? { ...item, ...updates } : item)
  if (!items.some((item) => item.id === id)) throw new Error('That financial item is not in this plan.')
  if (items.some((item) => !Number.isFinite(item.amount) || item.amount < 0)) throw new Error('Enter a valid non-negative amount.')
  const details = { ...plan.details, items }
  const analysis = calculateProfessionalFinance(details)
  return { ...plan, details, analysis, week: buildFinanceWeek(details, analysis, new Date(`${plan.week[0].date}T12:00:00`)), approvedAt: undefined }
}

export function editSavingsGoal(plan: ProfessionalFinancePlan, amount: number, frequency: SavingsGoal['frequency']): ProfessionalFinancePlan {
  if (!Number.isFinite(amount) || amount < 0 || !frequency) throw new Error('Enter a valid savings target and period.')
  const details = { ...plan.details, savingsGoal: { amount, frequency, estimated: true }, explicitNoSavingsGoal: amount === 0 }
  const analysis = calculateProfessionalFinance(details)
  return { ...plan, details, analysis, week: buildFinanceWeek(details, analysis, new Date(`${plan.week[0].date}T12:00:00`)), approvedAt: undefined }
}

export function editFinanceAction(plan: ProfessionalFinancePlan, date: string, actionId: string, updates: Partial<Pick<FinanceAction, 'title' | 'detail'>>): ProfessionalFinancePlan {
  let found = false
  const week = plan.week.map((day) => day.date === date ? { ...day, actions: day.actions.map((action) => {
    if (action.id !== actionId) return action
    found = true
    return { ...action, ...updates }
  }) } : day)
  if (!found) throw new Error('That weekly action is not in this plan.')
  if (week.some((day) => day.actions.some((action) => !action.title.trim() || !action.detail.trim()))) throw new Error('Action title and details cannot be empty.')
  return { ...plan, week, approvedAt: undefined }
}

export function removeFinanceAction(plan: ProfessionalFinancePlan, date: string, actionId: string): ProfessionalFinancePlan {
  let found = false
  const week = plan.week.map((day) => day.date === date ? { ...day, actions: day.actions.filter((action) => {
    if (action.id !== actionId) return true
    found = true
    return false
  }) } : day)
  if (!found) throw new Error('That weekly action is not in this plan.')
  return { ...plan, week, approvedAt: undefined }
}

export function addFinanceAction(plan: ProfessionalFinancePlan, date: string): ProfessionalFinancePlan {
  const week = plan.week.map((day) => day.date === date ? { ...day, actions: [...day.actions, {
    id: `custom-${date}-${Date.now()}`, date, kind: 'review' as const, title: 'New weekly action', detail: 'Add your task details.',
  }] } : day)
  if (!plan.week.some((day) => day.date === date)) throw new Error('That date is not in this week.')
  return { ...plan, week, approvedAt: undefined }
}

export function validateProfessionalPlan(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const plan = value as ProfessionalFinancePlan
  if (!plan.details || !Array.isArray(plan.details.items) || !plan.analysis || !Array.isArray(plan.week) || plan.week.length !== 7) return false
  if (nextFollowUp(plan.details) || !plan.approvedAt || !Number.isFinite(Date.parse(plan.generatedAt))) return false
  if (!plan.details.items.every((item) => typeof item.id === 'string' && !!item.label && Number.isFinite(item.amount) && item.amount >= 0 && (item.frequency === null || ['daily', 'weekly', 'monthly', 'annual', 'one-time'].includes(item.frequency)))) return false
  return plan.week.every((day) => isValidDate(day.date) && Array.isArray(day.actions) && day.actions.every((action) => !!action.id && !!action.title && !!action.detail))
}

export type FinanceStorage = Pick<Storage, 'getItem' | 'setItem'>
export const PROFESSIONAL_FINANCE_STORAGE_KEY = 'shivora:professional-finance:v1'

export function readApprovedProfessionalPlan(storage: FinanceStorage = localStorage): { plan: ProfessionalFinancePlan | null; ready: boolean; error: string | null } {
  try {
    const raw = storage.getItem(PROFESSIONAL_FINANCE_STORAGE_KEY)
    if (!raw) return { plan: null, ready: true, error: null }
    const value: unknown = JSON.parse(raw)
    return validateProfessionalPlan(value)
      ? { plan: value as ProfessionalFinancePlan, ready: true, error: null }
      : { plan: null, ready: false, error: 'Saved finance plan could not be validated and has not been overwritten.' }
  } catch {
    return { plan: null, ready: false, error: 'Saved finance plan could not be read and has not been overwritten.' }
  }
}

export function writeApprovedProfessionalPlan(plan: ProfessionalFinancePlan, storage: FinanceStorage = localStorage): { ok: boolean; error: string | null } {
  if (!validateProfessionalPlan(plan)) return { ok: false, error: 'Approve a complete, valid finance plan before saving.' }
  try {
    storage.setItem(PROFESSIONAL_FINANCE_STORAGE_KEY, JSON.stringify(plan))
    return { ok: true, error: null }
  } catch {
    return { ok: false, error: 'Could not save the approved finance plan on this device.' }
  }
}
