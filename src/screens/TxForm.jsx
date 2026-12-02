import { useState } from 'react'
import { remove, save } from '../firebase'
import { toDateStr } from '../lib/finance'
import { Field, Sheet, celebrate, readAmount } from '../ui'

const CATEGORIES = {
  expense: ['Food', 'Groceries', 'Rent', 'Transport', 'Bills', 'Shopping', 'Health', 'Entertainment', 'EMI', 'Other'],
  income: ['Salary', 'Freelance', 'Interest', 'Other'],
}
const TYPES = [['expense', 'Expense'], ['income', 'Credit'], ['saving', 'Saving']]

// `tx` is the transaction to edit, or a partial ({type, goalId}) to prefill a new one.
export default function TxForm({ uid, tx, goals, onClose }) {
  const [type, setType] = useState(tx.type || 'expense')
  const [category, setCategory] = useState(tx.category || '')
  const [err, setErr] = useState('')
  // An EMI payment or a repayment: its amount and type are what keep the loan's numbers right, so they stay fixed.
  const linked = Boolean(tx.emiId || tx.borrowId)

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const amount = readAmount(fd)
    if (!amount) return setErr('Enter an amount above 0.')
    if (type !== 'saving' && !category) return setErr('Pick a category.')
    // Spread first so an edited EMI payment or repayment keeps its link.
    const { id, ...old } = tx
    const data = { ...old, type, amount, date: fd.get('date'), note: fd.get('note').trim(), category: type === 'saving' ? 'Savings' : category }
    if (type === 'saving') data.goalId = fd.get('goalId')
    else delete data.goalId
    save(uid, 'transactions', data, id)
    const what = type === 'saving' ? 'Saving' : type === 'income' ? 'Credit' : 'Expense'
    celebrate(`${what} ${id ? 'updated' : 'added'}`)
    onClose()
  }

  return (
    <Sheet title={tx.id ? 'Edit entry' : 'Add entry'} onClose={onClose}>
      <form onSubmit={submit}>
        {linked && <p className="mb-3 rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-600">{tx.emiId ? 'EMI payment' : 'Repayment'}. You can change the date and note. To change the amount, delete this and record it again.</p>}
        <div className={`mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 ${linked ? 'hidden' : ''}`}>
          {TYPES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={type === key}
              className={`rounded-lg py-2 text-sm font-semibold ${type === key ? 'bg-white text-brand shadow-sm' : 'text-slate-500'}`}
              onClick={() => { setType(key); setCategory('') }}
            >
              {label}
            </button>
          ))}
        </div>
        <Field label="Amount (₹)">
          <input className="input text-2xl font-bold" name="amount" type="number" inputMode="decimal" step="any" min="0" placeholder="0" defaultValue={tx.amount} autoFocus={!tx.id} readOnly={linked} />
        </Field>
        {linked ? null : type === 'saving' ? (
          <Field label="Goal">
            <select className="input" name="goalId" defaultValue={tx.goalId || ''}>
              <option value="">General savings</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </Field>
        ) : (
          <div className="mb-3">
            <span className="label">Category</span>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES[type].map((c) => (
                <button key={c} type="button" aria-pressed={category === c} className={`chip ${category === c ? 'chip-on' : ''}`} onClick={() => setCategory(c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Date">
          <input className="input" name="date" type="date" required defaultValue={tx.date || toDateStr()} />
        </Field>
        <Field label={type === 'income' && category === 'Freelance' ? 'Client or project' : 'Note (optional)'}>
          <input className="input" name="note" maxLength={80} defaultValue={tx.note} />
        </Field>
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">Save</button>
        {tx.id && (
          <button
            type="button"
            className="btn-ghost mt-2 w-full text-rose-600"
            onClick={() => { if (confirm('Delete this entry?')) { remove(uid, 'transactions', tx.id); celebrate('Entry deleted', 'removed'); onClose() } }}
          >
            Delete
          </button>
        )}
      </form>
    </Sheet>
  )
}
