// Creates (or signs into) the demo account and resets it to a fixed set of mock data.
// Run: npm run seed    Safe to re-run: it wipes the demo user's data first, never anyone else's.
import { addMonths, monthOf, toDateStr } from '../src/lib/finance.js'

// Config and demo login come from .env (npm run seed loads it); nothing sensitive lives in this file.
const firebaseConfig = { apiKey: process.env.VITE_FIREBASE_API_KEY, projectId: process.env.VITE_FIREBASE_PROJECT_ID }
const DEMO = { email: process.env.DEMO_EMAIL, password: process.env.DEMO_PASSWORD }
if (!firebaseConfig.apiKey || !DEMO.email || !DEMO.password) throw new Error('Set VITE_FIREBASE_*, DEMO_EMAIL and DEMO_PASSWORD in .env first.')
const DOCS = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`

async function call(url, body, token) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok) throw Object.assign(new Error(json.error?.message || res.statusText), { code: json.error?.message })
  return json
}

async function signIn() {
  const auth = (action) =>
    call(`https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${firebaseConfig.apiKey}`, { ...DEMO, returnSecureToken: true })
  try {
    return await auth('signUp')
  } catch (e) {
    if (e.code !== 'EMAIL_EXISTS') throw e
    return auth('signInWithPassword')
  }
}

const field = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : { stringValue: v })
const encode = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, field(v)]))

// ---- mock data: July to today, shaped to exercise every screen ----
const today = toDateStr()
const thisMonth = monthOf(today)
const months = Array.from({ length: 6 }, (_, i) => addMonths(thisMonth, i - 5))
const docs = [] // [collection, id, data]
let n = 0
const tx = (data, id = `demo_${n++}`) => data.date <= today && docs.push(['transactions', id, { note: '', ...data }])

const EMIS = [
  // Next due this month: shows under "EMIs due soon" near its date.
  { id: 'bike', name: 'Bike loan', amount: 4200, dueDay: 5, startMonth: addMonths(thisMonth, -11), tenureMonths: 24, paidBefore: 6, paidThrough: -1 },
  // Last month unpaid: shows Overdue. Two payments left, so paying both shows the completion confetti.
  { id: 'phone', name: 'Phone EMI', amount: 2500, dueDay: 28, startMonth: addMonths(thisMonth, -11), tenureMonths: 12, paidBefore: 6, paidThrough: -2 },
  { id: 'home', name: 'Home loan', amount: 18500, dueDay: 10, startMonth: addMonths(thisMonth, -20), tenureMonths: 180, paidBefore: 15, paidThrough: -1 },
  // Fully paid: shows Completed.
  { id: 'laptop', name: 'Laptop EMI', amount: 3000, dueDay: 15, startMonth: addMonths(thisMonth, -17), tenureMonths: 12, paidBefore: 12, paidThrough: -99 },
]
for (const { id, paidThrough, ...emi } of EMIS) {
  docs.push(['emis', id, emi])
  for (const m of months) {
    if (m > addMonths(thisMonth, paidThrough)) continue
    tx({ type: 'expense', amount: emi.amount, category: 'EMI', date: `${m}-${String(Math.min(emi.dueDay, 28)).padStart(2, '0')}`, note: emi.name, emiId: id, emiMonth: m }, `emi_${id}_${m}`)
  }
}

docs.push(['goals', 'emergency', { name: 'Emergency fund', target: 300000 }])
docs.push(['goals', 'goa', { name: 'Goa trip', target: 60000 }])
docs.push(['goals', 'helmet', { name: 'Riding gear', target: 12000 }]) // reached: full bar
// Borrowed money: one untouched, one past halfway, one cleared.
docs.push(['borrows', 'ravi', { person: 'Ravi', amount: 15000, date: `${months[1]}-12`, note: 'Bike repair' }])
docs.push(['borrows', 'anu', { person: 'Anu', amount: 5000, date: `${months[3]}-08`, note: '' }])
docs.push(['borrows', 'office', { person: 'Office advance', amount: 8000, date: `${months[0]}-20`, note: '' }])
tx({ type: 'expense', amount: 5000, category: 'Repayment', date: `${months[2]}-15`, note: 'Repaid Ravi', borrowId: 'ravi' })
tx({ type: 'expense', amount: 4000, category: 'Repayment', date: `${months[4]}-15`, note: 'Repaid Ravi', borrowId: 'ravi' })
tx({ type: 'expense', amount: 8000, category: 'Repayment', date: `${months[2]}-25`, note: 'Repaid Office advance', borrowId: 'office' })

docs.push(['settings', 'main', { name: 'Demo', salary: 85000, salaryDay: 1 }])

months.forEach((m, i) => {
  const d = (day) => `${m}-${String(day).padStart(2, '0')}`
  // Current month's salary is left uncredited so the "Credit salary" button can be tried.
  if (m !== thisMonth) tx({ type: 'income', amount: 85000, category: 'Salary', date: d(1), note: 'Salary' }, `salary_${m}`)
  if (i % 2) tx({ type: 'income', amount: 12000 + i * 1500, category: 'Freelance', date: d(18), note: 'Website project' })
  if (i === 3) tx({ type: 'income', amount: 1840, category: 'Interest', date: d(30), note: 'FD interest' })
  tx({ type: 'expense', amount: 18000, category: 'Rent', date: d(3), note: 'Flat rent' })
  tx({ type: 'expense', amount: 4200 + i * 310, category: 'Groceries', date: d(1), note: 'Monthly stock-up' })
  tx({ type: 'expense', amount: 1650 + (i % 3) * 420, category: 'Groceries', date: d(16), note: 'Vegetables and milk' })
  tx({ type: 'expense', amount: 2890 + (i % 2) * 300, category: 'Bills', date: d(7), note: 'Electricity and internet' })
  tx({ type: 'expense', amount: 1200 + i * 90, category: 'Transport', date: d(9), note: 'Fuel' })
  tx({ type: 'expense', amount: 260, category: 'Food', date: d(1), note: 'Lunch' })
  tx({ type: 'expense', amount: 780 + i * 60, category: 'Food', date: d(12), note: 'Dinner out' })
  tx({ type: 'expense', amount: 450, category: 'Food', date: d(23), note: 'Swiggy' })
  if (i % 2 === 0) tx({ type: 'expense', amount: 3400 + i * 800, category: 'Shopping', date: d(20), note: 'Clothes' })
  if (i === 2) tx({ type: 'expense', amount: 2100, category: 'Health', date: d(14), note: 'Dentist' })
  tx({ type: 'expense', amount: 649, category: 'Entertainment', date: d(5), note: 'Subscriptions' })
  tx({ type: 'saving', amount: 8000, category: 'Savings', date: d(2), note: 'Auto transfer', goalId: 'emergency' })
  tx({ type: 'saving', amount: 3000 + i * 500, category: 'Savings', date: d(4), note: '', goalId: 'goa' })
  if (i < 3) tx({ type: 'saving', amount: 4000, category: 'Savings', date: d(6), note: '', goalId: 'helmet' })
})

// ---- reset and write ----
const { idToken, localId: uid } = await signIn()
const base = `users/${uid}`
const name = (col, id) => `${DOCS.split('/v1/')[1]}/${base}/${col}/${id}`

const writes = []
for (const col of ['transactions', 'emis', 'goals', 'borrows', 'settings']) {
  const { documents = [] } = await call(`${DOCS}/${base}/${col}?pageSize=1000`, null, idToken)
  for (const doc of documents) writes.push({ delete: doc.name })
}
const removed = writes.length
for (const [col, id, data] of docs) writes.push({ update: { name: name(col, id), fields: encode(data) } })
// Firestore accepts at most 500 writes per commit.
for (let i = 0; i < writes.length; i += 400) await call(`${DOCS}:commit`, { writes: writes.slice(i, i + 400) }, idToken)

console.log(`Demo account ready: ${DEMO.email}`)
console.log(`Removed ${removed} old docs, wrote ${docs.length} (${docs.filter((d) => d[0] === 'transactions').length} transactions).`)
