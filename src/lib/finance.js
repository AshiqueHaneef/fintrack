// Money and date logic. No Firebase, no React: tested with `npm test`.
// The only outside input is the display language, used for month and day names.
// Dates are local 'YYYY-MM-DD' strings and months 'YYYY-MM', so plain string compare sorts them.
import { locale } from './i18n.js'

const pad = (n) => String(n).padStart(2, '0')

export const toDateStr = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const monthOf = (dateStr) => dateStr.slice(0, 7)
export const dayOf = (dateStr) => Number(dateStr.slice(8))

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

// Due day 31 in a 30-day month falls on the last day of that month.
export function dueDate(month, dueDay) {
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  return `${month}-${pad(Math.min(dueDay, lastDay))}`
}

export const monthLabel = (month) =>
  new Date(`${month}-01T00:00`).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })

// Short month name for chart axes. Not a slice of the long name: that would cut Malayalam letters in half.
export const monthShort = (month) => new Date(`${month}-01T00:00`).toLocaleDateString(locale(), { month: 'short' })

export const dayLabel = (dateStr) =>
  new Date(`${dateStr}T00:00`).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })

export const inr = (n) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0)

const sum = (rows) => rows.reduce((t, r) => t + r.amount, 0)
// Rupees to the paisa: keeps 0.1 + 0.2 style float dust out of what is left to pay.
export const round2 = (n) => Math.round(n * 100) / 100

// [[category, total], ...] biggest first.
function byCategory(rows) {
  const totals = {}
  for (const t of rows) totals[t.category] = (totals[t.category] || 0) + t.amount
  return Object.entries(totals).sort((a, b) => b[1] - a[1])
}

export function monthSummary(txs, month) {
  const rows = txs.filter((t) => monthOf(t.date) === month)
  const expenses = rows.filter((t) => t.type === 'expense')
  const incomes = rows.filter((t) => t.type === 'income')
  const income = sum(incomes)
  const expense = sum(expenses)
  const saved = sum(rows.filter((t) => t.type === 'saving'))
  return {
    income,
    expense,
    saved,
    emi: sum(expenses.filter((t) => t.emiId)),
    balance: income - expense - saved,
    byCategory: byCategory(expenses),
    // Income split by source: Salary, Freelance, Interest, Other.
    bySource: byCategory(incomes),
  }
}

// An installment is paid when an expense carries its emiId + emiMonth,
// or when it is one of the `paidBefore` installments paid before the app was used.
export function emiState(emi, txs, today = toDateStr()) {
  const paidMonths = new Set(txs.filter((t) => t.type === 'expense' && t.emiId === emi.id).map((t) => t.emiMonth))
  const installments = Array.from({ length: emi.tenureMonths }, (_, i) => {
    const month = addMonths(emi.startMonth, i)
    const due = dueDate(month, emi.dueDay)
    const paid = i < (emi.paidBefore || 0) || paidMonths.has(month)
    return { month, due, status: paid ? 'paid' : due < today ? 'overdue' : 'due' }
  })
  const paidCount = installments.filter((i) => i.status === 'paid').length
  const next = installments.find((i) => i.status !== 'paid') || null
  return {
    installments,
    paidCount,
    next,
    // Nothing is owed for the current month: the next unpaid installment belongs to a later month.
    upToDate: !next || next.month > monthOf(today),
    // False while the first installment still lies in a future month.
    started: emi.startMonth <= monthOf(today),
    remaining: (emi.tenureMonths - paidCount) * emi.amount,
  }
}

const daysIn = (month) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

// Month report. For the running month everything is "so far", and the change
// compares against the same days of last month so a half month is never set against a full one.
export function monthReport(txs, month, today = toDateStr()) {
  const thisMonth = monthOf(today)
  const days = month < thisMonth ? daysIn(month) : month === thisMonth ? dayOf(today) : 0
  const lastDay = month < thisMonth ? 31 : days
  const spentIn = (m) => txs.filter((t) => t.type === 'expense' && monthOf(t.date) === m && dayOf(t.date) <= lastDay)
  const expenses = spentIn(month)
  const spent = sum(expenses)
  const before = sum(spentIn(addMonths(month, -1)))
  return {
    days,
    dailyAvg: days ? spent / days : 0,
    noSpendDays: days - new Set(expenses.map((t) => t.date)).size,
    biggest: expenses.reduce((top, t) => (!top || t.amount > top.amount ? t : top), null),
    entries: txs.filter((t) => monthOf(t.date) === month).length,
    change: before > 0 ? Math.round(((spent - before) / before) * 100) : null,
  }
}

// Every cell is quoted, so commas, quotes and line breaks in notes stay inside their cell.
export const toCsv = (txs) =>
  [['Date', 'Type', 'Category', 'Amount', 'Note'], ...[...txs].sort((a, b) => a.date.localeCompare(b.date)).map((t) => [t.date, t.type, t.category, t.amount, t.note || ''])]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n')

export const greeting = (hour = new Date().getHours()) => (hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')

// What can be spent per day for the rest of the month, today included.
export function safeToSpend(balance, today = toDateStr()) {
  const daysLeft = daysIn(monthOf(today)) - dayOf(today) + 1
  return { daysLeft, perDay: Math.max(0, Math.floor(balance / daysLeft)) }
}

// Expense total for each day of the month; index 0 is the 1st.
export function dailySpend(txs, month) {
  const days = Array(daysIn(month)).fill(0)
  for (const t of txs) if (t.type === 'expense' && monthOf(t.date) === month) days[dayOf(t.date) - 1] += t.amount
  return days
}

// Money borrowed from people. A repayment is an expense carrying the borrow's id.
// Rows come back in payoff order: smallest amount left first, cleared ones last.
export function borrowedSummary(borrows, txs) {
  const rows = borrows
    .map((b) => {
      const repaid = Math.min(b.amount, round2(sum(txs.filter((t) => t.type === 'expense' && t.borrowId === b.id))))
      return { ...b, repaid, remaining: round2(b.amount - repaid), closed: repaid >= b.amount }
    })
    .sort((a, b) => a.closed - b.closed || a.remaining - b.remaining)
  const total = sum(rows)
  const repaid = rows.reduce((t, r) => t + r.repaid, 0)
  return { rows, total, repaid, remaining: total - repaid, next: rows.find((r) => !r.closed) || null }
}

// All EMIs with their state: running ones first by nearest due date, finished ones last.
export function emiSummary(emis, txs, today = toDateStr()) {
  const rows = emis
    .map((emi) => ({ emi, ...emiState(emi, txs, today) }))
    // '9' sorts after any date, which puts finished loans (no next installment) at the end.
    .sort((a, b) => (a.next?.due || '9').localeCompare(b.next?.due || '9'))
  const active = rows.filter((r) => r.next)
  const paying = active.filter((r) => r.started)
  return {
    rows,
    active,
    paying,
    dueNow: active.filter((r) => !r.upToDate),
    outflow: paying.reduce((t, r) => t + r.emi.amount, 0),
    owed: rows.reduce((t, r) => t + r.emi.amount * r.emi.tenureMonths, 0),
    paid: rows.reduce((t, r) => t + r.emi.amount * r.paidCount, 0),
    // Month of the last installment among loans still running; undefined when none are.
    freeBy: active.map((r) => addMonths(r.emi.startMonth, r.emi.tenureMonths - 1)).sort().at(-1),
  }
}

// Each goal with what has been saved towards it.
export const goalProgress = (goals, txs) =>
  goals.map((g) => ({ ...g, saved: sum(txs.filter((t) => t.type === 'saving' && t.goalId === g.id)) }))
