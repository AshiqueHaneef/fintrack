import { CalendarClock, CircleAlert, CircleCheck, Flag, Landmark } from 'lucide-react'
import { useState } from 'react'
import Borrowed from './Borrowed'
import { remove, save } from '../firebase'
import { borrowedSummary, dayLabel, emiSummary, inr, monthLabel, monthOf, toDateStr } from '../lib/finance'
import { payEmi } from '../payEmi'
import { Bar, Field, Kpi, Ring, Sheet, Suggest, celebrate, readAmount } from '../ui'
import { tr } from '../lib/i18n'

// `locked`: payments exist. They are matched to installments by month, so the first month can no longer move.
function EmiForm({ uid, emi, locked, onClose }) {
  const [err, setErr] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const amount = readAmount(fd)
    const dueDay = Number(fd.get('dueDay'))
    const tenureMonths = Number(fd.get('tenureMonths'))
    const paidBefore = Number(fd.get('paidBefore'))
    const startMonth = locked ? emi.startMonth : fd.get('startMonth')
    if (!amount) return setErr(tr('Enter an EMI amount above 0.'))
    // Browsers without a month picker show a plain text box, so the format is checked here.
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth)) return setErr(tr('First EMI month must look like 2026-12 (year-month).'))
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return setErr(tr('Due day must be 1 to 31.'))
    if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 600) return setErr(tr('Tenure must be 1 to 600 months.'))
    if (!Number.isInteger(paidBefore) || paidBefore < 0 || paidBefore > tenureMonths) return setErr(tr('Already paid must be between 0 and the tenure.'))
    save(uid, 'emis', { name: fd.get('name').trim(), amount, dueDay, startMonth, tenureMonths, paidBefore }, emi.id)
    celebrate(tr(emi.id ? 'EMI updated' : 'EMI added'))
    onClose()
  }

  return (
    <Sheet title={tr(emi.id ? 'Edit EMI' : 'Add EMI')} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label={tr('Name')}>
          <input className="input" name="name" required maxLength={40} placeholder={tr('Home loan, phone, bike…')} defaultValue={emi.name} />
        </Field>
        <Field label={tr('Monthly EMI (₹)')}>
          <input className="input" name="amount" type="number" inputMode="decimal" step="any" min="0" defaultValue={emi.amount} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={tr('Due day of month')}>
            <input className="input" name="dueDay" type="number" inputMode="numeric" min="1" max="31" required defaultValue={emi.dueDay || 5} />
          </Field>
          <Field label={tr('First EMI month')}>
            <input className="input disabled:bg-slate-100 disabled:text-slate-500" name="startMonth" type="month" required placeholder="YYYY-MM" disabled={locked} defaultValue={emi.startMonth || monthOf(toDateStr())} />
          </Field>
          <Field label={tr('Tenure (months)')}>
            <input className="input" name="tenureMonths" type="number" inputMode="numeric" min="1" required defaultValue={emi.tenureMonths || 12} />
          </Field>
          <Field label={tr('Already paid (count)')}>
            <input className="input" name="paidBefore" type="number" inputMode="numeric" min="0" required defaultValue={emi.paidBefore || 0} />
          </Field>
        </div>
        {locked && <p className="mb-3 text-sm text-slate-500">{tr('First month is fixed once payments are recorded.')}</p>}
        {err && <p role="alert" className="mb-3 text-sm text-rose-600">{err}</p>}
        <button className="btn w-full">{tr('Save')}</button>
        {emi.id && (
          <button
            type="button"
            className="btn-ghost mt-2 w-full text-rose-600"
            onClick={() => { if (confirm(tr('Delete this EMI? Payments already recorded stay in your entries.'))) { remove(uid, 'emis', emi.id); celebrate(tr('EMI deleted'), 'removed'); onClose() } }}
          >
            {tr('Delete')}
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
  const { rows, active, paying, dueNow, outflow, owed, paid, freeBy } = emiSummary(emis, txs)

  return (
    <div>
      <div role="tablist" className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-900/5 p-1 lg:max-w-sm">
        {[['emi', `${tr('EMIs')} · ${active.length}`], ['borrowed', `${tr('Borrowed')} · ${borrowedSummary(borrows, txs).rows.filter((r) => !r.closed).length}`]].map(([key, label]) => (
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
            <Kpi icon={CalendarClock} tint="bg-violet-50 text-violet-600" label={tr('Monthly outflow')} value={inr(outflow)} hint={tr(paying.length === 1 ? 'across {n} loan' : 'across {n} loans', { n: paying.length })} />
            <Kpi
              icon={dueNow.length ? CircleAlert : CircleCheck}
              tint={dueNow.length ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-600'}
              label={tr('Still due this month')}
              value={inr(dueNow.reduce((t, r) => t + r.emi.amount, 0))}
              hint={dueNow.length ? tr('{n} not paid yet', { n: dueNow.length }) : tr('all paid, nothing pending')}
            />
            <Kpi icon={Landmark} tint="bg-slate-100 text-slate-700" label={tr('Total remaining')} value={inr(owed - paid)} hint={tr('of {amount} in all', { amount: inr(owed) })} />
            <Kpi icon={Flag} tint="bg-brand/10 text-brand" label={tr('Debt-free by')} value={freeBy ? monthLabel(freeBy) : tr('Now')} hint={tr(freeBy ? 'when the last EMI ends' : 'every loan is closed')} />
          </div>

          <section className="card flex items-center gap-4">
            <Ring value={paid} max={owed} color="#00b894" />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{tr('{amount} paid off so far', { amount: inr(paid) })}</div>
              <div className="mb-2 text-sm text-slate-500">
                {rows.length - active.length > 0 ? `${tr('{closed} of {all} loans closed.', { closed: rows.length - active.length, all: rows.length })} ` : ''}
                {tr('Every EMI you mark moves this ring.')}
              </div>
              <Bar value={paid} max={owed} className="bg-emerald-500" />
            </div>
          </section>
        </>
      )}

      {rows.length === 0 && (
        <Suggest
          title={tr('Track your EMIs')}
          items={['Home loan', 'Car loan', 'Bike loan', 'Personal loan', 'Phone EMI', 'Credit card EMI', 'Education loan'].map((name) => [tr(name), { name: tr(name) }])}
          onPick={setForm}
        >
          {tr('Add each loan once. Due dates, what is left and overdue months are worked out for you.')}
        </Suggest>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      {rows.map(({ emi, next, paidCount, remaining, upToDate, started }) => (
        <section key={emi.id} className="card">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">{emi.name}</h2>
              <div className="text-sm text-slate-500">{tr('{amount} / month · day {day}', { amount: inr(emi.amount), day: emi.dueDay })}</div>
            </div>
            <button className="btn-ghost -mr-2 -mt-1 py-1 text-sm" onClick={() => setForm(emi)}>{tr('Edit')}</button>
          </div>
          <Bar value={paidCount} max={emi.tenureMonths} className="bg-emerald-500" />
          <div className="mt-1 flex justify-between text-sm text-slate-500">
            <span>{tr('{paid} of {all} paid', { paid: paidCount, all: emi.tenureMonths })}</span>
            <span>{tr('{amount} left', { amount: inr(remaining) })}</span>
          </div>
          {next ? (
            <div className="mt-3 flex items-center justify-between gap-3">
              {!started ? (
                <span className="text-sm text-slate-500">{tr('First EMI {date}', { date: dayLabel(next.due) })}</span>
              ) : upToDate ? (
                <span className="text-sm text-slate-500">
                  <span className="font-semibold text-emerald-700">{tr('Paid for this month')}</span> · {tr('next {date}', { date: dayLabel(next.due) })}
                </span>
              ) : (
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE[next.status]}`}>
                  {tr(next.status === 'overdue' ? 'Overdue {date}' : 'Due {date}', { date: dayLabel(next.due) })}
                </span>
              )}
              <button className="btn-secondary py-1.5 text-sm" disabled={upToDate} onClick={() => payEmi(uid, emi, next)}>{tr(!started ? 'Not started' : upToDate ? 'Paid' : 'Mark paid')}</button>
            </div>
          ) : (
            <div className="mt-3 text-sm font-semibold text-emerald-700">{tr('Completed')}</div>
          )}
        </section>
      ))}
      </div>

      <button className="btn-secondary w-full lg:w-auto lg:px-8" onClick={() => setForm({})}>{tr('Add EMI')}</button>
      {form && <EmiForm uid={uid} emi={form} locked={Boolean(form.id) && txs.some((t) => t.emiId === form.id)} onClose={() => setForm(null)} />}
      </div>

      <div className={view === 'borrowed' ? '' : 'hidden'}>
        <Borrowed uid={uid} txs={txs} borrows={borrows} />
      </div>
    </div>
  )
}
