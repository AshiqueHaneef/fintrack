import { useState } from 'react'
import { addAt, useListAt, writeAt } from '../firebase'
import { dayLabel, inr, toDateStr } from '../lib/finance'
import { extendUntil } from '../lib/plan'
import { Field, Segmented, Sheet, celebrate } from '../ui'

// Owner-only panel (English only): approve payments, set who is limited, change plan settings.
// It works on names, emails, plans and payment requests. It cannot read anyone's money data;
// the database rules do not allow that even for an admin.
const notify = (uid, note) => addAt(`users/${uid}/notifications`, { ...note, read: false, createdAt: new Date().toISOString() }).catch((e) => alert(`Could not notify: ${e.message}`))

export default function Admin({ config, onClose }) {
  const [view, setView] = useState('payments')
  const [find, setFind] = useState('')
  const today = toDateStr()
  const pending = useListAt('payments', 'status', 'pending').sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const profiles = useListAt('profiles')
  const plans = Object.fromEntries(useListAt('plans').map((p) => [p.id, p]))

  const givePlus = (uid, days = config.days) => {
    const until = extendUntil(plans[uid]?.until, today, days)
    writeAt(`plans/${uid}`, { until, updatedAt: today })
    notify(uid, { kind: 'plus_active', until })
    return until
  }
  const approve = (p) => {
    const until = givePlus(p.uid)
    writeAt(`payments/${p.id}`, { status: 'approved', reviewedAt: new Date().toISOString() })
    celebrate(`Plus on for ${p.name || p.email} until ${dayLabel(until)}`)
  }
  const reject = (p) => {
    const reason = prompt('Reason shown to the user (optional):', 'We could not find this payment. Please check the reference number.')
    if (reason === null) return
    writeAt(`payments/${p.id}`, { status: 'rejected', reason, reviewedAt: new Date().toISOString() })
    notify(p.uid, { kind: 'payment_rejected', reason })
    celebrate('Marked as not confirmed', 'removed')
  }
  const removePlus = (uid) => {
    if (!confirm('Remove Plus from this user now?')) return
    writeAt(`plans/${uid}`, { until: '', updatedAt: today })
    notify(uid, { kind: 'plus_removed' })
  }

  const saveSettings = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const whole = (name, least) => Math.max(least, Math.round(Number(fd.get(name))) || least)
    writeAt('config/plan', {
      scope: fd.get('scope'),
      freeLimit: whole('freeLimit', 0),
      price: whole('price', 1),
      days: whole('days', 1),
      upiId: fd.get('upiId').trim(),
      payeeName: fd.get('payeeName').trim(),
    })
    celebrate('Plan settings saved')
  }

  const shown = profiles
    .filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(find.toLowerCase()))
    .sort((a, b) => (b.seenAt || '').localeCompare(a.seenAt || ''))

  return (
    <Sheet title="Admin" onClose={onClose}>
      <Segmented className="mb-4" options={[['payments', `Payments · ${pending.length}`], ['users', `Users · ${profiles.length}`], ['settings', 'Settings']]} value={view} onChange={setView} />

      {view === 'payments' && (
        <div className="space-y-3">
          {pending.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No payments waiting.</p>}
          {pending.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-200 p-3">
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{p.name || '(no name)'}</div>
                  <div className="truncate text-sm text-slate-500">{p.email}</div>
                </div>
                <div className="text-right font-semibold whitespace-nowrap">{inr(p.amount)}</div>
              </div>
              <dl className="mt-2 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-slate-500">UPI reference</dt><dd className="font-medium select-all">{p.utr}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Note code</dt><dd className="select-all">Fintrack {p.ref}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Sent</dt><dd>{new Date(p.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
              </dl>
              <p className="mt-2 text-xs text-slate-500">Find this reference in your UPI app before approving.</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button className="btn-secondary py-1.5 text-sm" onClick={() => reject(p)}>Not found</button>
                <button className="btn py-1.5 text-sm" onClick={() => approve(p)}>Approve · {config.days} days</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {view === 'users' && (
        <div className="space-y-3">
          <input className="input" placeholder="Search name or email" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search users" />
          {shown.map((p) => {
            const plan = plans[p.id] || {}
            const plus = plan.until && plan.until >= today
            // Same rule as planState: who the free limit applies to depends on the setting.
            const limited = config.scope === 'all' ? !plan.exempt : config.scope === 'selected' && Boolean(plan.limited)
            return (
              <div key={p.id} className="rounded-2xl border border-slate-200 p-3">
                <div className="truncate font-semibold">{p.name || '(no name)'}</div>
                <div className="truncate text-sm text-slate-500">{p.email}</div>
                <div className="mt-1 text-sm">
                  {plus ? <span className="font-semibold text-emerald-700">Plus until {dayLabel(plan.until)}</span> : limited ? <span className="font-semibold text-amber-700">Limited · {config.freeLimit} entries a month</span> : <span className="text-slate-600">No limit</span>}
                  {p.seenAt && <span className="text-slate-400"> · seen {dayLabel(p.seenAt)}</span>}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button className="btn-secondary py-1 text-sm" onClick={() => { const until = givePlus(p.id); celebrate(`Plus until ${dayLabel(until)}`) }}>+{config.days} days Plus</button>
                  {plus && <button className="btn-secondary py-1 text-sm" onClick={() => removePlus(p.id)}>Remove Plus</button>}
                  {config.scope !== 'none' && <button className="btn-secondary py-1 text-sm" onClick={() => writeAt(`plans/${p.id}`, { ...(config.scope === 'all' ? { exempt: limited } : { limited: !limited }), updatedAt: today })}>{limited ? 'Remove limit' : 'Limit this user'}</button>}
                </div>
              </div>
            )
          })}
          {shown.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No users match.</p>}
        </div>
      )}

      {view === 'settings' && (
        <form onSubmit={saveSettings} key={JSON.stringify(config)}>
          <Field label="Who has the free limit">
            <select className="input" name="scope" defaultValue={config.scope}>
              <option value="selected">Only users I pick (Users tab)</option>
              <option value="all">Everyone, except users I free</option>
              <option value="none">Nobody (plan switched off)</option>
            </select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Free entries / month"><input className="input" name="freeLimit" type="number" min="0" defaultValue={config.freeLimit} /></Field>
            <Field label="Plus price (₹)"><input className="input" name="price" type="number" min="1" defaultValue={config.price} /></Field>
            <Field label="Plus lasts (days)"><input className="input" name="days" type="number" min="1" defaultValue={config.days} /></Field>
          </div>
          <Field label="UPI ID that receives payments"><input className="input" name="upiId" autoComplete="off" spellCheck={false} placeholder="name@bank" defaultValue={config.upiId} /></Field>
          <Field label="Name shown to payers"><input className="input" name="payeeName" maxLength={60} defaultValue={config.payeeName} /></Field>
          <p className="mb-3 text-sm text-slate-500">Users see the UPI ID and name on the upgrade screen. Leave the UPI ID empty to close payments.</p>
          <button className="btn w-full">Save settings</button>
        </form>
      )}
    </Sheet>
  )
}
