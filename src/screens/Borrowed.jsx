import { useState } from 'react'
import { remove, save } from '../firebase'
import { borrowedSummary, dayLabel, inr, toDateStr } from '../lib/finance'
import { cheer } from '../lib/quotes'
import { Bar, Field, Sheet, Suggest, celebrate, readAmount } from '../ui'

function BorrowForm({ uid, borrow, onClose }) {
  const [err, setErr] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const amount = readAmount(fd)
    if (!amount) return setErr('Enter an amount above 0.')
    save(uid, 'borrows', { person: fd.get('person').trim(), amount, date: fd.get('date'), note: fd.get('note').trim() }, borrow.id)
    celebrate(borrow.id ? 'Updated' : `Added ${fd.get('person').trim()} to borrowed`)
    onClose()
  }

  return (
    <Sheet title={borrow.id ? 'Edit borrowed money' : 'Borrowed money'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Borrowed from">
          <input className="input" name="person" required maxLength={40} placeholder="Name" defaultValue={borrow.person} />
        </Field>
        <Field label="Amount (₹)">
          <input className="input" name="amount" type="number" inputMode="decimal" step="any" min="0" defaultValue={borrow.amount} />
        </Field>
        <Field label="Borrowed on">
          <input className="input" name="date" type="date" required defaultValue={borrow.date || toDateStr()} />
        </Field>
        <Field label="Note (optional)">
          <input className="input" name="note" maxLength={80} placeholder="What it was for" defaultValue={borrow.note} />
        </Field>
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">Save</button>
        {borrow.id && (
          <button
            type="button"
            className="btn-ghost mt-2 w-full text-rose-600"
            onClick={() => { if (confirm('Delete this? Repayments already recorded stay in your entries.')) { remove(uid, 'borrows', borrow.id); celebrate('Deleted', 'removed'); onClose() } }}
          >
            Delete
          </button>
        )}
      </form>
    </Sheet>
  )
}

function RepayForm({ uid, row, onClose }) {
  const [err, setErr] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const amount = readAmount(fd)
    if (!amount) return setErr('Enter an amount above 0.')
    if (amount > row.remaining) return setErr(`Only ${inr(row.remaining)} is left to repay.`)
    // A repayment is a normal expense, so it also lowers this month's balance.
    save(uid, 'transactions', { type: 'expense', amount, category: 'Repayment', date: fd.get('date'), note: `Repaid ${row.person}`, borrowId: row.id })
    if (amount === row.remaining) celebrate(`Cleared with ${row.person}`, 'big')
    else celebrate(`${inr(amount)} repaid to ${row.person}`)
    onClose()
  }

  return (
    <Sheet title={`Repay ${row.person}`} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label={`Amount (₹), ${inr(row.remaining)} left`}>
          <input className="input text-2xl font-bold" name="amount" type="number" inputMode="decimal" step="any" min="0" defaultValue={row.remaining} />
        </Field>
        <Field label="Paid on">
          <input className="input" name="date" type="date" required defaultValue={toDateStr()} />
        </Field>
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">Save repayment</button>
      </form>
    </Sheet>
  )
}

export default function Borrowed({ uid, txs, borrows }) {
  const [form, setForm] = useState(null)
  const [repay, setRepay] = useState(null)
  const { rows, total, repaid, remaining, next } = borrowedSummary(borrows, txs)

  return (
    <div className="space-y-4">
      <h2 className="hidden px-1 pt-6 font-display text-2xl lg:block">Borrowed</h2>

      {rows.length === 0 && (
        <Suggest title="Nothing borrowed" items={['A friend', 'Family', 'Office advance', 'Credit card dues'].map((person) => [person, { person }])} onPick={setForm}>
          Keep it that way. If you do owe someone, add it here and watch it shrink to zero.
        </Suggest>
      )}

      {rows.length > 0 && (
        <section className="card lg:max-w-md">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <span className="font-semibold">{remaining > 0 ? `${inr(remaining)} to go` : 'All cleared'}</span>
            <span className="text-sm text-slate-500">{inr(repaid)} of {inr(total)} repaid</span>
          </div>
          <Bar value={repaid} max={total} className="bg-emerald-500" />
          <p className="mt-2 text-sm text-slate-600">
            {next ? `Close the smallest first: ${next.person}, ${inr(next.remaining)} left. One name off the list builds momentum for the rest.` : 'You owe nobody. That is worth protecting.'}
          </p>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {rows.map((row) => (
          <section key={row.id} className="card">
            <div className="mb-2 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate font-semibold">{row.person}</h3>
                <div className="text-sm text-slate-500">
                  {inr(row.amount)} · {dayLabel(row.date)}
                  {row.note && ` · ${row.note}`}
                </div>
              </div>
              <button className="btn-ghost -mr-2 -mt-1 py-1 text-sm" onClick={() => setForm(row)}>Edit</button>
            </div>
            <Bar value={row.repaid} max={row.amount} className="bg-emerald-500" />
            <div className="mt-1 flex justify-between text-sm text-slate-500">
              <span>{inr(row.repaid)} repaid</span>
              <span>{inr(row.remaining)} left</span>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className={`text-sm ${row.closed ? 'font-semibold text-emerald-700' : 'text-slate-600'}`}>{cheer(row)}</span>
              {!row.closed && <button className="btn py-1.5 text-sm whitespace-nowrap" onClick={() => setRepay(row)}>Repay</button>}
            </div>
          </section>
        ))}
      </div>

      <button className="btn-secondary w-full lg:w-auto lg:px-8" onClick={() => setForm({})}>Add borrowed money</button>
      {form && <BorrowForm uid={uid} borrow={form} onClose={() => setForm(null)} />}
      {repay && <RepayForm uid={uid} row={repay} onClose={() => setRepay(null)} />}
    </div>
  )
}
