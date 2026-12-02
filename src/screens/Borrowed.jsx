import { CircleAlert, CircleCheck, HandCoins, Users } from 'lucide-react'
import { useState } from 'react'
import { remove, save } from '../firebase'
import { borrowedSummary, dayLabel, inr, toDateStr } from '../lib/finance'
import { cheer } from '../lib/quotes'
import { Bar, Field, Kpi, Ring, Sheet, Suggest, celebrate, readAmount } from '../ui'
import { tr } from '../lib/i18n'

function BorrowForm({ uid, borrow, onClose }) {
  const [err, setErr] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const amount = readAmount(fd)
    if (!amount) return setErr(tr('Enter an amount above 0.'))
    save(uid, 'borrows', { person: fd.get('person').trim(), amount, date: fd.get('date'), note: fd.get('note').trim() }, borrow.id)
    celebrate(borrow.id ? tr('Updated') : tr('Added {person} to borrowed', { person: fd.get('person').trim() }))
    onClose()
  }

  return (
    <Sheet title={tr(borrow.id ? 'Edit borrowed money' : 'Borrowed money')} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label={tr('Borrowed from')}>
          <input className="input" name="person" required maxLength={40} placeholder={tr('Name')} defaultValue={borrow.person} />
        </Field>
        <Field label={tr('Amount (₹)')}>
          <input className="input" name="amount" type="number" inputMode="decimal" step="any" min="0" defaultValue={borrow.amount} />
        </Field>
        <Field label={tr('Borrowed on')}>
          <input className="input" name="date" type="date" required defaultValue={borrow.date || toDateStr()} />
        </Field>
        <Field label={tr('Note (optional)')}>
          <input className="input" name="note" maxLength={80} placeholder={tr('What it was for')} defaultValue={borrow.note} />
        </Field>
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">{tr('Save')}</button>
        {borrow.id && (
          <button
            type="button"
            className="btn-ghost mt-2 w-full text-rose-600"
            onClick={() => { if (confirm(tr('Delete this? Repayments already recorded stay in your entries.'))) { remove(uid, 'borrows', borrow.id); celebrate(tr('Deleted'), 'removed'); onClose() } }}
          >
            {tr('Delete')}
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
    if (!amount) return setErr(tr('Enter an amount above 0.'))
    if (amount > row.remaining) return setErr(tr('Only {amount} is left to repay.', { amount: inr(row.remaining) }))
    // A repayment is a normal expense, so it also lowers this month's balance.
    save(uid, 'transactions', { type: 'expense', amount, category: 'Repayment', date: fd.get('date'), note: row.person, borrowId: row.id })
    if (amount === row.remaining) celebrate(tr('Cleared with {person}', { person: row.person }), 'big')
    else celebrate(tr('{amount} repaid to {person}', { amount: inr(amount), person: row.person }))
    onClose()
  }

  return (
    <Sheet title={tr('Repay {person}', { person: row.person })} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label={tr('Amount (₹), {amount} left', { amount: inr(row.remaining) })}>
          <input className="input text-2xl font-bold" name="amount" type="number" inputMode="decimal" step="any" min="0" defaultValue={row.remaining} />
        </Field>
        <Field label={tr('Paid on')}>
          <input className="input" name="date" type="date" required defaultValue={toDateStr()} />
        </Field>
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">{tr('Save repayment')}</button>
      </form>
    </Sheet>
  )
}

export default function Borrowed({ uid, txs, borrows }) {
  const [form, setForm] = useState(null)
  const [repay, setRepay] = useState(null)
  const { rows, total, repaid, remaining, next } = borrowedSummary(borrows, txs)
  const open = rows.filter((r) => !r.closed).length

  return (
    <div className="space-y-4">
      {rows.length === 0 && (
        <Suggest title={tr('Nothing borrowed')} items={['A friend', 'Family', 'Office advance', 'Credit card dues'].map((person) => [tr(person), { person: tr(person) }])} onPick={setForm}>
          {tr('Keep it that way. If you do owe someone, add it here and watch it shrink to zero.')}
        </Suggest>
      )}

      {rows.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi icon={HandCoins} tint="bg-stone-100 text-stone-700" label={tr('Borrowed in all')} value={inr(total)} hint={tr(rows.length === 1 ? 'from {n} source' : 'from {n} sources', { n: rows.length })} />
            <Kpi icon={CircleCheck} tint="bg-emerald-50 text-emerald-600" label={tr('Repaid')} value={inr(repaid)} hint={tr('{n}% of it', { n: total > 0 ? Math.round((repaid / total) * 100) : 0 })} />
            <Kpi icon={remaining ? CircleAlert : CircleCheck} tint={remaining ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-600'} label={tr('Still to go')} value={inr(remaining)} hint={tr(remaining ? 'left to repay' : 'nothing left')} />
            <Kpi icon={Users} tint="bg-brand/10 text-brand" label={tr('Still owed to')} value={open} hint={tr(open === 1 ? 'person' : 'people')} />
          </div>

          <section className="card flex items-center gap-4">
            <Ring value={repaid} max={total} color="#00b894" />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{remaining > 0 ? tr('{amount} to go', { amount: inr(remaining) }) : tr('All cleared')}</div>
              <p className="mb-2 text-sm text-slate-600">
                {next ? tr('Close the smallest first: {person}, {amount} left. One name off the list builds momentum for the rest.', { person: next.person, amount: inr(next.remaining) }) : tr('You owe nobody. That is worth protecting.')}
              </p>
              <Bar value={repaid} max={total} className="bg-emerald-500" />
            </div>
          </section>
        </>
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
              <button className="btn-ghost -mr-2 -mt-1 py-1 text-sm" onClick={() => setForm(row)}>{tr('Edit')}</button>
            </div>
            <Bar value={row.repaid} max={row.amount} className="bg-emerald-500" />
            <div className="mt-1 flex justify-between text-sm text-slate-500">
              <span>{tr('{amount} repaid', { amount: inr(row.repaid) })}</span>
              <span>{tr('{amount} left', { amount: inr(row.remaining) })}</span>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className={`text-sm ${row.closed ? 'font-semibold text-emerald-700' : 'text-slate-600'}`}>{cheer(row)}</span>
              {!row.closed && <button className="btn py-1.5 text-sm whitespace-nowrap" onClick={() => setRepay(row)}>{tr('Repay')}</button>}
            </div>
          </section>
        ))}
      </div>

      <button className="btn-secondary w-full lg:w-auto lg:px-8" onClick={() => setForm({})}>{tr('Add borrowed money')}</button>
      {form && <BorrowForm uid={uid} borrow={form} onClose={() => setForm(null)} />}
      {repay && <RepayForm uid={uid} row={repay} onClose={() => setRepay(null)} />}
    </div>
  )
}
