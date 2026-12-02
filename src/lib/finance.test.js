import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths, borrowedSummary, dailySpend, dueDate, emiState, emiSummary, goalProgress, greeting, monthReport, monthSummary, safeToSpend, toCsv } from './finance.js'

test('addMonths crosses year boundary', () => {
  assert.equal(addMonths('2026-11', 3), '2027-02')
  assert.equal(addMonths('2026-01', -1), '2025-12')
})

test('dueDate clamps to last day of short months', () => {
  assert.equal(dueDate('2027-02', 31), '2027-02-28')
  assert.equal(dueDate('2026-12', 5), '2026-12-05')
})

test('monthSummary totals only the given month', () => {
  const txs = [
    { type: 'income', amount: 50000, category: 'Salary', date: '2026-12-01' },
    { type: 'income', amount: 7000, category: 'Freelance', date: '2026-12-10' },
    { type: 'income', amount: 5000, category: 'Freelance', date: '2026-12-22' },
    { type: 'income', amount: 9999, category: 'Freelance', date: '2026-11-22' },
    { type: 'expense', amount: 1200, category: 'Food', date: '2026-12-03' },
    { type: 'expense', amount: 800, category: 'Food', date: '2026-12-09' },
    { type: 'expense', amount: 9000, category: 'EMI', date: '2026-12-05', emiId: 'a', emiMonth: '2026-12' },
    { type: 'saving', amount: 5000, category: 'Savings', date: '2026-12-02' },
    { type: 'expense', amount: 999, category: 'Food', date: '2026-11-30' },
  ]
  const s = monthSummary(txs, '2026-12')
  assert.equal(s.income, 62000)
  assert.deepEqual(s.bySource, [['Salary', 50000], ['Freelance', 12000]])
  assert.equal(s.expense, 11000)
  assert.equal(s.emi, 9000)
  assert.equal(s.saved, 5000)
  assert.equal(s.balance, 46000)
  assert.deepEqual(s.byCategory, [['EMI', 9000], ['Food', 2000]])
})

test('emiState tracks paid, overdue, due and remaining', () => {
  const emi = { id: 'a', amount: 1000, dueDay: 5, startMonth: '2026-09', tenureMonths: 6, paidBefore: 1 }
  const txs = [
    { type: 'expense', emiId: 'a', emiMonth: '2026-10' },
    { type: 'expense', emiId: 'other', emiMonth: '2026-11' },
    // A payment later edited into a credit must stop counting as paid.
    { type: 'income', emiId: 'a', emiMonth: '2026-11' },
  ]
  const s = emiState(emi, txs, '2026-12-01')
  assert.deepEqual(s.installments.map((i) => i.status), ['paid', 'paid', 'overdue', 'due', 'due', 'due'])
  assert.equal(s.paidCount, 2)
  assert.deepEqual(s.next, { month: '2026-11', due: '2026-11-05', status: 'overdue' })
  assert.equal(s.remaining, 4000)
  assert.equal(s.upToDate, false)
  // Once November and December are paid, nothing more can be marked until January.
  const paid = emiState(emi, [...txs, { type: 'expense', emiId: 'a', emiMonth: '2026-11' }, { type: 'expense', emiId: 'a', emiMonth: '2026-12' }], '2026-12-01')
  assert.equal(paid.next.month, '2027-01')
  assert.equal(paid.upToDate, true)
})

test('emiState has no next installment once fully paid', () => {
  const emi = { id: 'a', amount: 1000, dueDay: 5, startMonth: '2026-01', tenureMonths: 2, paidBefore: 2 }
  const s = emiState(emi, [], '2026-12-01')
  assert.equal(s.next, null)
  assert.equal(s.remaining, 0)
})

const REPORT_TXS = [
  { type: 'expense', amount: 300, category: 'Food', date: '2026-12-02', note: 'Lunch' },
  { type: 'expense', amount: 900, category: 'Rent', date: '2026-12-02', note: 'Rent' },
  { type: 'expense', amount: 200, category: 'Food', date: '2026-12-05' },
  { type: 'expense', amount: 5000, category: 'Shopping', date: '2026-12-20' },
  { type: 'income', amount: 9000, category: 'Salary', date: '2026-12-01' },
  { type: 'expense', amount: 1000, category: 'Food', date: '2026-11-04' },
  { type: 'expense', amount: 7000, category: 'Rent', date: '2026-11-25' },
]

test('monthReport for the running month counts only days so far, like for like', () => {
  const r = monthReport(REPORT_TXS, '2026-12', '2026-12-10')
  assert.equal(r.days, 10)
  assert.equal(r.dailyAvg, 140)
  assert.equal(r.noSpendDays, 8)
  assert.equal(r.biggest.amount, 900)
  assert.equal(r.entries, 5)
  // 1400 so far vs 1000 in the first 10 days of November; the 25 Nov rent is not counted.
  assert.equal(r.change, 40)
})

test('monthReport for a finished month uses the whole month', () => {
  const r = monthReport(REPORT_TXS, '2026-11', '2026-12-10')
  assert.equal(r.days, 30)
  assert.equal(r.biggest.amount, 7000)
  assert.equal(r.noSpendDays, 28)
  assert.equal(r.change, null)
})

test('toCsv sorts by date and keeps commas and quotes inside a cell', () => {
  const csv = toCsv([
    { type: 'expense', amount: 50, category: 'Food', date: '2026-12-02', note: 'tea, "special"' },
    { type: 'income', amount: 100, category: 'Salary', date: '2026-12-01' },
  ])
  assert.deepEqual(csv.split('\n'), [
    '"Date","Type","Category","Amount","Note"',
    '"2026-12-01","income","Salary","100",""',
    '"2026-12-02","expense","Food","50","tea, ""special"""',
  ])
})

test('nudge picks an honest line from the numbers', async () => {
  const { nudge, quoteFor } = await import('./quotes.js')
  const quiet = { change: null, noSpendDays: 0 }
  assert.match(nudge({ income: 0, expense: 0, saved: 0, balance: 0 }, quiet), /Fresh month/)
  assert.match(nudge({ income: 1000, expense: 100, saved: 250, balance: 650 }, quiet), /saved 25%/)
  assert.match(nudge({ income: 1000, expense: 1500, saved: 0, balance: -500 }, quiet), /past this month's income/)
  assert.match(nudge({ income: 1000, expense: 100, saved: 50, balance: 850 }, { change: -12, noSpendDays: 0 }), /12% lower/)
  assert.equal(nudge({ income: 1000, expense: 100, saved: 50, balance: 850 }, quiet), null)
  assert.equal(quoteFor('2026-12-01'), quoteFor('2026-12-01'))
  assert.notEqual(quoteFor('2026-12-01'), quoteFor('2026-12-02'))
})

test('greeting follows the clock', () => {
  assert.deepEqual([3, 9, 12, 16, 17, 23].map(greeting), ['Still up', 'Good morning', 'Good afternoon', 'Good afternoon', 'Good evening', 'Good evening'])
})

test('safeToSpend spreads the balance over the days left, today included', () => {
  assert.deepEqual(safeToSpend(31000, '2026-12-01'), { daysLeft: 31, perDay: 1000 })
  assert.deepEqual(safeToSpend(500, '2026-12-31'), { daysLeft: 1, perDay: 500 })
  assert.equal(safeToSpend(-200, '2026-12-10').perDay, 0)
})

test('dailySpend sums expenses per day and ignores other types and months', () => {
  const days = dailySpend(REPORT_TXS, '2026-12')
  assert.equal(days.length, 31)
  assert.equal(days[1], 1200)
  assert.equal(days[4], 200)
  assert.equal(days[0], 0)
})

test('borrowedSummary totals repayments and orders smallest remaining first', async () => {
  const borrows = [
    { id: 'a', person: 'Arun', amount: 10000 },
    { id: 'b', person: 'Bala', amount: 3000 },
    { id: 'c', person: 'Chitra', amount: 2000 },
  ]
  const txs = [
    { type: 'expense', borrowId: 'a', amount: 4000 },
    { type: 'expense', borrowId: 'a', amount: 1000 },
    { type: 'expense', borrowId: 'c', amount: 2500 }, // overpaid: counts as fully repaid, never negative
    { type: 'expense', borrowId: 'zzz', amount: 999 },
    { type: 'income', borrowId: 'b', amount: 3000 }, // not an expense: must not count as a repayment
    { type: 'expense', amount: 500 },
  ]
  const s = borrowedSummary(borrows, txs)
  assert.deepEqual(s.rows.map((r) => [r.person, r.repaid, r.remaining, r.closed]), [
    ['Bala', 0, 3000, false],
    ['Arun', 5000, 5000, false],
    ['Chitra', 2000, 0, true],
  ])
  assert.equal(s.total, 15000)
  assert.equal(s.repaid, 7000)
  assert.equal(s.remaining, 8000)
  assert.equal(s.next.person, 'Bala')
  assert.equal(borrowedSummary([], txs).next, null)

  const { cheer } = await import('./quotes.js')
  assert.match(cheer(s.rows[0]), /first repayment/i)
  assert.match(cheer(s.rows[1]), /Halfway/)
  assert.match(cheer(s.rows[2]), /Cleared/)
  assert.match(cheer({ amount: 1000, repaid: 950, remaining: 50, closed: false }), /Almost there/)
})

test('borrowedSummary leaves no float dust in what is left', () => {
  const s = borrowedSummary([{ id: 'a', person: 'A', amount: 100 }], [
    { type: 'expense', borrowId: 'a', amount: 32.7 },
    { type: 'expense', borrowId: 'a', amount: 0.1 },
  ])
  assert.equal(s.rows[0].remaining, 67.2)
})

test('emiSummary orders loans and treats a future-start loan as not started', () => {
  const emis = [
    { id: 'done', amount: 500, dueDay: 5, startMonth: '2026-01', tenureMonths: 2, paidBefore: 2 },
    { id: 'future', amount: 2000, dueDay: 5, startMonth: '2027-02', tenureMonths: 12, paidBefore: 0 },
    { id: 'now', amount: 1000, dueDay: 10, startMonth: '2026-11', tenureMonths: 6, paidBefore: 1 },
  ]
  const s = emiSummary(emis, [], '2026-12-01')
  assert.deepEqual(s.rows.map((r) => r.emi.id), ['now', 'future', 'done'])
  assert.deepEqual(s.active.map((r) => [r.emi.id, r.started, r.upToDate]), [['now', true, false], ['future', false, true]])
  assert.deepEqual(s.dueNow.map((r) => r.emi.id), ['now'])
  assert.equal(s.outflow, 1000) // the loan that has not started is not this month's outflow
  assert.equal(s.owed, 500 * 2 + 2000 * 12 + 1000 * 6)
  assert.equal(s.paid, 500 * 2 + 1000)
  assert.equal(s.freeBy, '2028-01')
  assert.equal(emiSummary([], [], '2026-12-01').freeBy, undefined)
})

test('goalProgress counts only savings linked to the goal', () => {
  const rows = goalProgress([{ id: 'g', name: 'Trip', target: 1000 }, { id: 'h', name: 'Fund', target: 500 }], [
    { type: 'saving', goalId: 'g', amount: 300 },
    { type: 'saving', goalId: 'g', amount: 200 },
    { type: 'expense', goalId: 'g', amount: 999 },
    { type: 'saving', amount: 50 },
  ])
  assert.deepEqual(rows.map((r) => [r.id, r.saved]), [['g', 500], ['h', 0]])
})
