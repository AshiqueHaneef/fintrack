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

test('every phrase passed to tr() has a Malayalam translation with the same placeholders', async () => {
  const { readdirSync, readFileSync } = await import('node:fs')
  const ml = (await import('./ml.js')).default
  const files = readdirSync('src', { recursive: true }).filter((f) => /\.jsx?$/.test(f) && !/ml\.js|\.test\.js/.test(f))
  const keys = new Set()
  for (const file of files) {
    const code = readFileSync(`src/${file}`, 'utf8')
    for (const [, key] of code.matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)) keys.add(key.replaceAll("\\'", "'"))
  }
  assert.ok(keys.size > 150, 'expected to find the phrases in the source')
  const brand = new Set(['Fintrack'])
  const missing = [...keys].filter((k) => !ml[k] && !brand.has(k))
  assert.deepEqual(missing, [])
  const slots = (s) => (s.match(/\{\w+\}/g) || []).sort().join()
  const mismatched = Object.entries(ml).filter(([en, text]) => slots(en) !== slots(text)).map(([en]) => en)
  assert.deepEqual(mismatched, [])
})

test('tr falls back to English and fills placeholders', async () => {
  const { tr } = await import('./i18n.js')
  assert.equal(tr('Repaid {person}', { person: 'Ravi' }), 'Repaid Ravi')
  assert.equal(tr('Some phrase nobody translated'), 'Some phrase nobody translated')
})

test('aiContext sends totals only: no names, notes or emails', async () => {
  const { aiContext, aiPrompt } = await import('./ai.js')
  const context = aiContext({
    month: '2026-12',
    today: '2026-12-10',
    txs: [
      { type: 'income', amount: 50000, category: 'Salary', date: '2026-12-01', note: 'SECRETNOTE from Acme' },
      { type: 'expense', amount: 1200, category: 'Food', date: '2026-12-03', note: 'SECRETNOTE dinner with Priya' },
      { type: 'expense', amount: 2000, category: 'Repayment', date: '2026-12-04', note: 'Repaid SECRETPERSON', borrowId: 'b' },
      { type: 'saving', amount: 3000, category: 'Savings', date: '2026-12-02', goalId: 'g' },
    ],
    emis: [{ id: 'e', name: 'SECRETLOAN', amount: 4000, dueDay: 5, startMonth: '2026-10', tenureMonths: 12, paidBefore: 2 }],
    borrows: [{ id: 'b', person: 'SECRETPERSON', amount: 5000, date: '2026-11-01', note: 'SECRETNOTE' }],
    goals: [{ id: 'g', name: 'SECRETGOAL', target: 10000 }],
  })
  const sent = aiPrompt('Summarise my month', context, 'en')
  assert.doesNotMatch(sent, /SECRET/)
  assert.equal(context.income, 50000)
  assert.equal(context.spentByCategory.Food, 1200)
  assert.equal(context.borrowedFromPeople.remaining, 3000)
  assert.deepEqual(context.savingsGoals, [{ target: 10000, saved: 3000 }])
  assert.equal(context.emis.stillDueThisMonth, 4000)
  assert.match(aiPrompt('q', context, 'ml'), /in Malayalam/)
})

test('parseSpoken turns a spoken phrase into an entry draft', async () => {
  const { parseSpoken } = await import('./voice.js')
  const got = (text) => { const { type, category, amount } = parseSpoken(text); return [type, category, amount] }
  assert.deepEqual(parseSpoken('250 food lunch'), { type: 'expense', category: 'Food', amount: 250, note: 'food lunch' })
  assert.deepEqual(parseSpoken('spent 1,200 rupees on petrol'), { type: 'expense', category: 'Transport', amount: 1200, note: 'petrol' })
  assert.deepEqual(parseSpoken('haircut 300'), { type: 'expense', category: 'Other', amount: 300, note: 'haircut' })
  assert.deepEqual(got('received 15000 from client'), ['income', 'Freelance', 15000])
  assert.deepEqual(got('salary 85000'), ['income', 'Salary', 85000])
  assert.equal(parseSpoken('saved 5000').type, 'saving')
  assert.equal(parseSpoken('lunch with friends').amount, null)
  // Malayalam, including nouns with case endings and English words written in Malayalam script
  assert.deepEqual(parseSpoken('ചായ 20 രൂപ'), { type: 'expense', category: 'Food', amount: 20, note: 'ചായ' })
  assert.deepEqual(got('ചായക്ക് 20 രൂപ'), ['expense', 'Food', 20])
  assert.deepEqual(got('പെട്രോളിന് 500'), ['expense', 'Transport', 500])
  assert.deepEqual(got('ബസിന് 20'), ['expense', 'Transport', 20])
  assert.deepEqual(got('250 ഫുഡ് ലഞ്ച്'), ['expense', 'Food', 250])
  // the price is not always the first number
  assert.deepEqual(got('bus ticket 2 persons 40'), ['expense', 'Transport', 40])
  assert.deepEqual(got('5 kg rice 300'), ['expense', 'Groceries', 300])
  assert.equal(parseSpoken('iphone 15 for 80000').amount, 80000)
  assert.equal(parseSpoken('20 rupees tea for 3 people').amount, 20)
  assert.deepEqual(parseSpoken('1.5k petrol'), { type: 'expense', category: 'Transport', amount: 1500, note: 'petrol' })
  assert.equal(parseSpoken('2 lakh salary').amount, 200000)
  // words that used to flip an expense into income or saving
  assert.deepEqual(got('credit card bill 5000'), ['expense', 'Bills', 5000])
  assert.deepEqual(got('paid 500 to client'), ['expense', 'Other', 500])
  assert.equal(parseSpoken('security deposit 10000').type, 'expense')
})

test('readAiReply only lets valid entry drafts through', async () => {
  const { readAiReply } = await import('./ai.js')
  const today = '2026-12-02'
  // a plain answer, with and without JSON
  assert.deepEqual(readAiReply('{"kind":"answer","text":"• You spent 100."}', today), { kind: 'answer', text: '• You spent 100.' })
  assert.deepEqual(readAiReply('Just some text', today), { kind: 'answer', text: 'Just some text' })
  // a draft wrapped in a code fence, as models often send it
  const fenced = '```json\n{"kind":"add","entries":[{"type":"expense","amount":250,"category":"Food","date":"2026-12-01","note":"lunch"}]}\n```'
  assert.deepEqual(readAiReply(fenced, today), { kind: 'add', entries: [{ type: 'expense', amount: 250, category: 'Food', date: '2026-12-01', note: 'lunch' }] })
  // everything the model could get wrong is corrected or dropped, never trusted
  const messy = JSON.stringify({ kind: 'add', entries: [
    { type: 'expense', amount: 99.999, category: 'Gadgets', date: 'yesterday', note: 'x'.repeat(200) },
    { type: 'delete', amount: 40, category: 'Transport' },
    { type: 'saving', amount: 500, category: 'Food', date: '2026-11-30' },
    { type: 'income', amount: -5, category: 'Salary' },
    { type: 'expense', amount: 'lots', category: 'Food' },
  ] })
  const drafts = readAiReply(messy, today).entries
  assert.deepEqual(drafts.map((d) => [d.type, d.amount, d.category, d.date]), [
    ['expense', 100, 'Other', '2026-12-02'],
    ['expense', 40, 'Transport', '2026-12-02'],
    ['saving', 500, 'Savings', '2026-11-30'],
  ])
  assert.equal(drafts[0].note.length, 80)
  // nothing usable to add becomes a message, not an empty draft
  assert.equal(readAiReply('{"kind":"add","entries":[{"type":"expense","amount":0}]}', today).kind, 'answer')
  assert.equal(readAiReply('{"kind":"add"}', today).kind, 'answer')
})

test('planState counts only self-added entries of this month against the free limit', async () => {
  const { DEFAULT_CONFIG, planState, extendUntil, upiLink, payRef } = await import('./plan.js')
  const today = '2026-12-10'
  const mine = (n, month = '2026-12') => Array.from({ length: n }, (_, i) => ({ id: `m${month}${i}`, createdAt: `${month}-05` }))
  const txs = [...mine(24), ...mine(9, '2026-11'), { id: 'salary_2026-12' }, { id: 'emi_a_2026-12', emiId: 'a' }, { id: 'old-entry' }]

  // By default nobody is limited until the admin picks them
  assert.equal(planState({ config: DEFAULT_CONFIG, plan: null, txs: [...txs, { createdAt: today }], today }).unlimited, true)
  const ALL = { ...DEFAULT_CONFIG, scope: 'all' }
  const picked = planState({ config: DEFAULT_CONFIG, plan: { limited: true }, txs: [...txs, { createdAt: today }], today })
  assert.deepEqual([picked.unlimited, picked.canAdd], [false, false])
  const free = planState({ config: ALL, plan: null, txs, today })
  assert.deepEqual([free.used, free.left, free.canAdd, free.unlimited], [24, 1, true, false])
  const full = planState({ config: ALL, plan: null, txs: [...txs, ...mine(1, '2026-12').map((t) => ({ ...t, id: 'x' }))], today })
  assert.deepEqual([full.used, full.left, full.canAdd], [25, 0, false])

  // Plus, an exempt account, or the restriction switched off all lift the limit
  assert.equal(planState({ config: ALL, plan: { until: '2026-12-10' }, txs: full.used ? [...txs, { createdAt: today }] : txs, today }).canAdd, true)
  assert.equal(planState({ config: ALL, plan: { until: '2026-12-09' }, txs: [...txs, { createdAt: today }], today }).canAdd, false) // expired yesterday
  assert.equal(planState({ config: ALL, plan: { exempt: true }, txs: [...txs, { createdAt: today }], today }).canAdd, true)
  assert.equal(planState({ config: { ...DEFAULT_CONFIG, scope: 'none' }, plan: { limited: true }, txs: [...txs, { createdAt: today }], today }).canAdd, true)

  // renewing early adds to the time left; renewing after expiry starts from today
  assert.equal(extendUntil('2026-12-20', today, 30), '2027-01-19')
  assert.equal(extendUntil('2026-11-01', today, 30), '2027-01-09')
  assert.equal(extendUntil(undefined, today, 30), '2027-01-09')

  assert.equal(payRef('abCdef123'), 'FTABCDEF')
  assert.equal(upiLink({ upiId: 'name@bank', payeeName: 'A B', price: 99 }, 'FTABCDEF'), 'upi://pay?pa=name%40bank&pn=A%20B&am=99&cu=INR&tn=Fintrack%20FTABCDEF')
})
