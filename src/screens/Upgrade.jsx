import { useEffect, useState } from 'react'
import { addAt } from '../firebase'
import { dayLabel, inr } from '../lib/finance'
import { tr } from '../lib/i18n'
import { payRef, upiLink } from '../lib/plan'
import { Field, Sheet, celebrate } from '../ui'

// Plus plan: what it is, how to pay by UPI, and where the request stands.
// Payment is checked by a person, so the sheet is clear that activation is not instant.
export default function Upgrade({ user, name, config, usage, pending, onClose }) {
  const [qr, setQr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = payRef(user.uid)
  const link = upiLink(config, ref)
  const open = Boolean(config.upiId)

  // The QR library loads only when this sheet is opened.
  useEffect(() => {
    if (!open || pending) return
    let live = true
    import('qrcode').then((QR) => QR.toDataURL(link, { margin: 1, width: 440 })).then((url) => live && setQr(url)).catch(() => {})
    return () => { live = false }
  }, [link, open, pending])

  const submit = async (e) => {
    e.preventDefault()
    const utr = new FormData(e.target).get('utr').trim()
    if (!/^[A-Za-z0-9]{8,30}$/.test(utr)) return setMsg(tr('Enter the UPI reference number from your payment app (usually 12 digits).'))
    setBusy(true)
    setMsg('')
    try {
      await addAt('payments', { uid: user.uid, email: user.email, name: name || '', amount: config.price, utr, ref, status: 'pending', createdAt: new Date().toISOString() })
      celebrate(tr('Payment details sent'))
    } catch {
      setMsg(tr('Could not send. Check your internet and try again.'))
    }
    setBusy(false)
  }

  return (
    <Sheet title={tr('Fintrack Plus')} onClose={onClose}>
      {usage.plus && (
        <div className="mb-4 rounded-2xl bg-emerald-50 p-4 text-emerald-900">
          <div className="font-semibold">{tr('Plus is active')}</div>
          <p className="text-sm">{tr('Unlimited entries until {date}.', { date: dayLabel(usage.until) })}</p>
        </div>
      )}
      {pending ? (
        <div className="rounded-2xl bg-amber-50 p-4 text-amber-900">
          <div className="font-semibold">{tr('Payment under review')}</div>
          <p className="mt-1 text-sm">{tr('We check each payment by hand. Plus is usually switched on within 1 to 2 hours. You will get a notification here once it is active.')}</p>
          <p className="mt-2 text-sm">{tr('Reference you sent: {utr}', { utr: pending.utr })}</p>
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl border border-slate-200 p-3">
              <div className="font-semibold">{tr('Free')}</div>
              <div className="text-slate-500">{tr('{n} entries a month', { n: config.freeLimit })}</div>
              <div className="mt-1 text-slate-500">{tr('{used} used this month', { used: usage.used })}</div>
            </div>
            <div className="rounded-2xl border-2 border-brand p-3">
              <div className="font-semibold text-brand">{tr('Plus')} · {inr(config.price)}</div>
              <div className="text-slate-500">{tr('Unlimited entries')}</div>
              <div className="mt-1 text-slate-500">{tr('for {n} days', { n: config.days })}</div>
            </div>
          </div>

          {!open ? (
            <p className="rounded-2xl bg-slate-100 p-4 text-sm text-slate-600">{tr('Payments are not open yet. Please check back soon.')}</p>
          ) : (
            <>
              <h3 className="font-semibold">{tr('1. Pay {amount} by UPI', { amount: inr(config.price) })}</h3>
              <a className="btn mt-2 block w-full text-center lg:hidden" href={link}>{tr('Open my UPI app')}</a>
              {qr && <img className="mx-auto mt-3 h-52 w-52 rounded-2xl border border-slate-200" src={qr} alt={tr('UPI QR code to pay {amount}', { amount: inr(config.price) })} />}
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-slate-500">{tr('UPI ID')}</dt><dd className="font-medium break-all select-all">{config.upiId}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">{tr('Name')}</dt><dd className="font-medium">{config.payeeName}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">{tr('Note to add')}</dt><dd className="font-medium select-all">Fintrack {ref}</dd></div>
              </dl>

              <h3 className="mt-5 font-semibold">{tr('2. Tell us you paid')}</h3>
              <form className="mt-2" onSubmit={submit}>
                <Field label={tr('UPI reference number')}>
                  <input className="input" name="utr" required inputMode="numeric" autoComplete="off" maxLength={30} placeholder={tr('12-digit number shown after payment')} />
                </Field>
                {msg && <p role="alert" className="mb-3 text-sm text-rose-600">{msg}</p>}
                <button className="btn w-full" disabled={busy}>{tr('I have paid')}</button>
              </form>
              <p className="mt-3 text-sm text-slate-500">{tr('We check each payment by hand. Plus is usually switched on within 1 to 2 hours. You will get a notification here once it is active.')}</p>
            </>
          )}
        </>
      )}
    </Sheet>
  )
}
