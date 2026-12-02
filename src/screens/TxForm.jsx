import { useState } from 'react'
import { remove, save } from '../firebase'
import { ENTRY_CATEGORIES } from '../lib/ai'
import { toDateStr } from '../lib/finance'
import { Field, Segmented, Sheet, celebrate, readAmount } from '../ui'
import { tr } from '../lib/i18n'
import { parseSpoken } from '../lib/voice'
import { MicButton } from '../Voice'

const TYPES = [['expense', 'Expense'], ['income', 'Credit'], ['saving', 'Saving']]

// `tx` is the transaction to edit, or a partial ({type, goalId}) to prefill a new one.
export default function TxForm({ uid, tx, goals, onClose }) {
  const [type, setType] = useState(tx.type || 'expense')
  const [category, setCategory] = useState(tx.category || '')
  const [err, setErr] = useState('')
  const [amount, setAmount] = useState(tx.amount ?? '')
  const [note, setNote] = useState(tx.note ?? '')
  // What the mic last heard, shown back so the user can see what was understood.
  const [heard, setHeard] = useState('')
  // An EMI payment or a repayment: its amount and type are what keep the loan's numbers right, so they stay fixed.
  const linked = Boolean(tx.emiId || tx.borrowId)

  const fillFromVoice = (text) => {
    const spoken = parseSpoken(text)
    setType(spoken.type)
    setCategory(spoken.type === 'saving' ? '' : spoken.category)
    // Only what was actually heard is filled in; anything already typed stays.
    if (spoken.amount) setAmount(spoken.amount)
    if (spoken.note) setNote(spoken.note)
    setHeard(text)
    setErr(spoken.amount ? '' : tr('Could not catch an amount. Say it like: 250 food lunch'))
  }

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const rupees = readAmount(fd)
    if (!rupees) return setErr(tr('Enter an amount above 0.'))
    if (type !== 'saving' && !category) return setErr(tr('Pick a category.'))
    // Spread first so an edited EMI payment or repayment keeps its link.
    const { id, ...old } = tx
    const data = { ...old, type, amount: rupees, date: fd.get('date'), note: note.trim(), category: type === 'saving' ? 'Savings' : category }
    if (type === 'saving') data.goalId = fd.get('goalId')
    else delete data.goalId
    // Marks an entry the person added by hand; these are what the free plan counts each month.
    if (!id) data.createdAt = toDateStr()
    save(uid, 'transactions', data, id)
    const what = type === 'saving' ? 'Saving' : type === 'income' ? 'Credit' : 'Expense'
    celebrate(tr(`${what} ${id ? 'updated' : 'added'}`))
    onClose()
  }

  return (
    <Sheet title={tr(tx.id ? 'Edit entry' : 'Add entry')} onClose={onClose}>
      <form onSubmit={submit}>
        {linked && <p className="mb-3 rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-600">{tr(tx.emiId ? 'EMI payment' : 'Repayment')}. {tr('You can change the date and note. To change the amount, delete this and record it again.')}</p>}
        {!tx.id && (
          <div className="mb-4">
            <MicButton className="btn-secondary w-full" label={tr('Say it: "250 food lunch"')} onText={fillFromVoice} />
            {heard && <p className="mt-1 text-sm text-slate-500">{tr('Heard: {text}', { text: heard })}</p>}
          </div>
        )}
        {!linked && <Segmented className="mb-4" options={TYPES.map(([key, label]) => [key, tr(label)])} value={type} onChange={(key) => { setType(key); setCategory('') }} />}
        <Field label={tr('Amount (₹)')}>
          <input className="input text-2xl font-bold" name="amount" type="number" inputMode="decimal" step="any" min="0" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus={!tx.id} readOnly={linked} />
        </Field>
        {linked ? null : type === 'saving' ? (
          <Field label={tr('Goal')}>
            <select className="input" name="goalId" defaultValue={tx.goalId || ''}>
              <option value="">{tr('General savings')}</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </Field>
        ) : (
          <div className="mb-3">
            <span className="label">{tr('Category')}</span>
            <div className="flex flex-wrap gap-2">
              {ENTRY_CATEGORIES[type].map((c) => (
                <button key={c} type="button" aria-pressed={category === c} className={`chip ${category === c ? 'chip-on' : ''}`} onClick={() => setCategory(c)}>
                  {tr(c)}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label={tr('Date')}>
          <input className="input" name="date" type="date" required defaultValue={tx.date || toDateStr()} />
        </Field>
        <Field label={tr(type === 'income' && category === 'Freelance' ? 'Client or project' : 'Note (optional)')}>
          <input className="input" name="note" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">{tr('Save')}</button>
        {tx.id && (
          <button
            type="button"
            className="btn-ghost mt-2 w-full text-rose-600"
            onClick={() => { if (confirm(tr('Delete this entry?'))) { remove(uid, 'transactions', tx.id); celebrate(tr('Entry deleted'), 'removed'); onClose() } }}
          >
            {tr('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}
