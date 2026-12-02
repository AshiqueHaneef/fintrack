import { CalendarClock, CircleAlert, CircleCheck, Flag, Landmark } from 'lucide-react'
import { useState } from 'react'
import Borrowed from './Borrowed'
import { remove, save } from '../firebase'
import { addMonths, borrowedSummary, dayLabel, emiState, inr, monthLabel, monthOf, toDateStr } from '../lib/finance'
import { Bar, Field, Kpi, Ring, Sheet, Suggest, celebrate, readAmount } from '../ui'

// Fixed doc id per EMI + month: tapping "Mark paid" twice cannot record two payments.
export const payEmi = (uid, emi, installment) => {
  save(
    uid,
    'transactions',
    { type: 'expense', amount: emi.amount, category: 'EMI', date: toDateStr(), note: emi.name, emiId: emi.id, emiMonth: installment.month },
    `emi_${emi.id}_${installment.month}`,
  )
  // Installments are paid in order, so paying the final month finishes the loan.
  const last = installment.month === addMonths(emi.startMonth, emi.tenureMonths - 1)
  celebrate(last ? `${emi.name} fully paid` : 'EMI marked paid', last ? 'big' : 'done')
}

function EmiForm({ uid, emi, onClose }) {
  const [err, setErr] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const amount = readAmount(fd)
    const dueDay = Number(fd.get('dueDay'))
    const tenureMonths = Number(fd.get('tenureMonths'))
    const paidBefore = Number(fd.get('paidBefore'))
    if (!amount) return setErr('Enter an EMI amount above 0.')
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return setErr('Due day must be 1 to 31.')
    if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 600) return setErr('Tenure must be 1 to 600 months.')
    if (!Number.isInteger(paidBefore) || paidBefore < 0 || paidBefore > tenureMonths) return setErr('Already paid must be between 0 and the tenure.')
    save(uid, 'emis', { name: fd.get('name').trim(), amount, dueDay, startMonth: fd.get('startMonth'), tenureMonths, paidBefore }, emi.id)
    celebrate(emi.id ? 'EMI updated' : 'EMI added')
    onClose()
  }

  return (
    <Sheet title={emi.id ? 'Edit EMI' : 'Add EMI'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Name">
          <input className="input" name="name" required maxLength={40} placeholder="Home loan, phone, bike…" defaultValue={emi.name} />
        </Field>
        <Field label="Monthly EMI (₹)">
          <input className="input" name="amount" type="number" inputMode="decimal" step="any" min="0" defaultValue={emi.amount} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due day of month">
            <input className="input" name="dueDay" type="number" inputMode="numeric" min="1" max="31" required defaultValue={emi.dueDay || 5} />
          </Field>
          <Field label="First EMI month">
            <input className="input" name="startMonth" type="month" required defaultValue={emi.startMonth || monthOf(toDateStr())} />
          </Field>
          <Field label="Tenure (months)">
            <input className="input" name="tenureMonths" type="number" inputMode="numeric" min="1" required defaultValue={emi.tenureMonths || 12} />
          </Field>
          <Field label="Already paid (count)">
            <input className="input" name="paidBefore" type="number" inputMode="numeric" min="0" required defaultValue={emi.paidBefore || 0} />
          </Field>
        </div>
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">Save</button>
        {emi.id && (
          <button
            type="button"
            className="btn-ghost mt-2 w-full text-rose-600"
            onClick={() => { if (confirm('Delete this EMI? Payments already recorded stay in your entries.')) { remove(uid, 'emis', emi.id); celebrate('EMI deleted', 'removed'); onClose() } }}
          >
            Delete
          </button>
        )}
      </form>
    </Sheet>
  )
}

const BADGE = { due: 'bg-amber-100 text-amber-800', overdue: 'bg-rose-100 text-rose-700' }

export default function Emis({ uid, txs, emis, borrows }) {
  const [form, setForm] = useState(null)
  const [view, setView] = useState('emi')
  const rows = emis.map((emi) => ({ emi, ...emiState(emi, txs) }))
  // Running EMIs first by nearest due date, finished ones last.
  rows.sort((a, b) => (a.next?.due || '9').localeCompare(b.next?.due || '9'))
  const active = rows.filter((r) => r.next)
  const dueNow = active.filter((r) => !r.upToDate)
  const outflow = active.reduce((t, r) => t + r.emi.amount, 0)
  const owed = rows.reduce((t, r) => t + r.emi.amount * r.emi.tenureMonths, 0)
  const paid = rows.reduce((t, r) => t + r.emi.amount * r.paidCount, 0)
  // Month of the last installment among loans still running ('YYYY-MM' strings sort by date).
  const freeBy = active.map((r) => addMonths(r.emi.startMonth, r.emi.tenureMonths - 1)).sort().at(-1)

  return (
    <div>
      <div role="tablist" className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-900/5 p-1 lg:max-w-sm">
        {[['emi', `EMIs · ${active.length}`], ['borrowed', `Borrowed · ${borrowedSummary(borrows, txs).rows.filter((r) => !r.closed).length}`]].map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={view === key}
            className={`rounded-lg py-2 text-sm font-semibold ${view === key ? 'bg-white text-brand shadow-sm' : 'text-slate-500'}`}
            onClick={() => setView(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={`space-y-4 ${view === 'emi' ? '' : 'hidden'}`}>
      {rows.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi icon={CalendarClock} tint="bg-violet-50 text-violet-600" label="Monthly outflow" value={inr(outflow)} hint={`across ${active.length} ${active.length === 1 ? 'loan' : 'loans'}`} />
            <Kpi
              icon={dueNow.length ? CircleAlert : CircleCheck}
              tint={dueNow.length ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-600'}
              label="Still due this month"
              value={inr(dueNow.reduce((t, r) => t + r.emi.amount, 0))}
              hint={dueNow.length ? `${dueNow.length} not paid yet` : 'all paid, nothing pending'}
            />
            <Kpi icon={Landmark} tint="bg-slate-100 text-slate-700" label="Total remaining" value={inr(owed - paid)} hint={`of ${inr(owed)} in all`} />
            <Kpi icon={Flag} tint="bg-brand/10 text-brand" label="Debt-free by" value={freeBy ? monthLabel(freeBy) : 'Now'} hint={freeBy ? 'when the last EMI ends' : 'every loan is closed'} />
          </div>

          <section className="card flex items-center gap-4">
            <Ring value={paid} max={owed} color="#00b894" />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{inr(paid)} paid off so far</div>
              <div className="mb-2 text-sm text-slate-500">
                {rows.length - active.length > 0 ? `${rows.length - active.length} of ${rows.length} loans closed. ` : ''}
                Every EMI you mark moves this ring.
              </div>
              <Bar value={paid} max={owed} className="bg-emerald-500" />
            </div>
          </section>
        </>
      )}

      {rows.length === 0 && (
        <Suggest
          title="Track your EMIs"
          items={['Home loan', 'Car loan', 'Bike loan', 'Personal loan', 'Phone EMI', 'Credit card EMI', 'Education loan'].map((name) => [name, { name }])}
          onPick={setForm}
        >
          Add each loan once. Due dates, what is left and overdue months are worked out for you.
        </Suggest>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      {rows.map(({ emi, next, paidCount, remaining, upToDate }) => (
        <section key={emi.id} className="card">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">{emi.name}</h2>
              <div className="text-sm text-slate-500">{inr(emi.amount)} / month · day {emi.dueDay}</div>
            </div>
            <button className="btn-ghost -mr-2 -mt-1 py-1 text-sm" onClick={() => setForm(emi)}>Edit</button>
          </div>
          <Bar value={paidCount} max={emi.tenureMonths} className="bg-emerald-500" />
          <div className="mt-1 flex justify-between text-sm text-slate-500">
            <span>{paidCount} of {emi.tenureMonths} paid</span>
            <span>{inr(remaining)} left</span>
          </div>
          {next ? (
            <div className="mt-3 flex items-center justify-between gap-3">
              {upToDate ? (
                <span className="text-sm text-slate-500">
                  <span className="font-semibold text-emerald-700">Paid for this month</span> · next {dayLabel(next.due)}
                </span>
              ) : (
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE[next.status]}`}>
                  {next.status === 'overdue' ? 'Overdue' : 'Due'} {dayLabel(next.due)}
                </span>
              )}
              <button className="btn-secondary py-1.5 text-sm" disabled={upToDate} onClick={() => payEmi(uid, emi, next)}>{upToDate ? 'Paid' : 'Mark paid'}</button>
            </div>
          ) : (
            <div className="mt-3 text-sm font-semibold text-emerald-700">Completed</div>
          )}
        </section>
      ))}
      </div>

      <button className="btn-secondary w-full lg:w-auto lg:px-8" onClick={() => setForm({})}>Add EMI</button>
      {form && <EmiForm uid={uid} emi={form} onClose={() => setForm(null)} />}
      </div>

      <div className={view === 'borrowed' ? '' : 'hidden'}>
        <Borrowed uid={uid} txs={txs} borrows={borrows} />
      </div>
    </div>
  )
}
