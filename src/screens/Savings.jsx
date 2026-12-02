import { useState } from 'react'
import { remove, save } from '../firebase'
import { addMonths, inr, monthLabel, monthOf, toDateStr, goalProgress, monthShort } from '../lib/finance'
import { Bar, Field, Sheet, Suggest, celebrate, readAmount } from '../ui'
import { tr } from '../lib/i18n'

function GoalForm({ uid, goal, onClose }) {
  const [err, setErr] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const target = readAmount(fd, 'target')
    if (!target) return setErr(tr('Enter a target above 0.'))
    save(uid, 'goals', { name: fd.get('name').trim(), target }, goal.id)
    celebrate(tr(goal.id ? 'Goal updated' : 'Goal added'))
    onClose()
  }

  return (
    <Sheet title={tr(goal.id ? 'Edit goal' : 'New goal')} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label={tr('Goal name')}>
          <input className="input" name="name" required maxLength={40} placeholder={tr('Emergency fund, trip, bike…')} defaultValue={goal.name} />
        </Field>
        <Field label={tr('Target (₹)')}>
          <input className="input" name="target" type="number" inputMode="decimal" step="any" min="0" defaultValue={goal.target} />
        </Field>
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">{tr('Save')}</button>
        {goal.id && (
          <button
            type="button"
            className="btn-ghost mt-2 w-full text-rose-600"
            onClick={() => { if (confirm(tr('Delete this goal? Its deposits stay in your entries.'))) { remove(uid, 'goals', goal.id); celebrate(tr('Goal deleted'), 'removed'); onClose() } }}
          >
            {tr('Delete')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

export default function Savings({ uid, txs, goals, salary, onAdd }) {
  const [form, setForm] = useState(null)
  const savings = txs.filter((t) => t.type === 'saving')
  const total = savings.reduce((t, s) => t + s.amount, 0)
  const thisMonth = monthOf(toDateStr())
  const trend = Array.from({ length: 6 }, (_, i) => {
    const month = addMonths(thisMonth, i - 5)
    return { month, amount: savings.filter((s) => monthOf(s.date) === month).reduce((t, s) => t + s.amount, 0) }
  })
  const peak = Math.max(...trend.map((m) => m.amount))

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
      <section className="card">
        <div className="text-sm text-slate-500">{tr('Total saved')}</div>
        <div className="text-4xl font-bold tracking-tight">{inr(total)}</div>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">{tr('Last 6 months')}</h2>
        <ul className="flex h-24 items-end gap-3">
          {trend.map((m) => (
            <li key={m.month} className="flex h-full flex-1 flex-col justify-end text-center" aria-label={`${monthLabel(m.month)}: ${inr(m.amount)}`}>
              <div className="rounded-t-[4px] bg-emerald-500" style={{ height: `${peak > 0 ? (m.amount / peak) * 100 : 0}%`, minHeight: 2 }} />
              <div className="mt-1 text-xs text-slate-500">{monthShort(m.month)}</div>
            </li>
          ))}
        </ul>
      </section>

      </div>

      {goals.length === 0 && (
        <Suggest
          title={tr('Start with one goal')}
          items={[
            // Three months of pay is a common first target for an emergency fund.
            ['Emergency fund', { name: 'Emergency fund', target: salary > 0 ? salary * 3 : undefined }],
            ['Vacation', { name: 'Vacation' }],
            ['New phone', { name: 'New phone' }],
            ['Home down payment', { name: 'Home down payment' }],
            ['Wedding', { name: 'Wedding' }],
            ['Education', { name: 'Education' }],
          ].map(([label, goal]) => [tr(label), { ...goal, name: tr(goal.name) }])}
          onPick={setForm}
        >
          {tr('Money with a name gets saved. An emergency fund comes first:')} {salary > 0 ? tr('three months of pay, {amount}, is a solid start.', { amount: inr(salary * 3) }) : tr('aim for three months of pay.')}
        </Suggest>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
      {goalProgress(goals, txs).map(({ saved, ...g }) => {
        return (
          <section key={g.id} className="card">
            <div className="mb-2 flex items-start justify-between gap-3">
              <h2 className="font-semibold">{g.name}</h2>
              <button className="btn-ghost -mr-2 -mt-1 py-1 text-sm" onClick={() => setForm(g)}>{tr('Edit')}</button>
            </div>
            <Bar value={saved} max={g.target} className="bg-emerald-500" />
            <div className="mt-1 flex items-center justify-between text-sm text-slate-500">
              <span>{tr('{saved} of {target}', { saved: inr(saved), target: inr(g.target) })}</span>
              <button className="font-semibold text-brand" onClick={() => onAdd({ type: 'saving', goalId: g.id })}>{tr('+ Deposit')}</button>
            </div>
          </section>
        )
      })}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:max-w-md">
        <button className="btn" onClick={() => onAdd({ type: 'saving' })}>{tr('Add deposit')}</button>
        <button className="btn-secondary" onClick={() => setForm({})}>{tr('New goal')}</button>
      </div>
      {form && <GoalForm uid={uid} goal={form} onClose={() => setForm(null)} />}
    </div>
  )
}
