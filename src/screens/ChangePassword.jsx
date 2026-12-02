import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth'
import { useState } from 'react'
import { authMessage } from '../lib/authErrors'
import { tr } from '../lib/i18n'
import { Field, PasswordInput, celebrate } from '../ui'

// Profile section: folded away until asked for. The current password is checked first,
// so someone who picks up an unlocked phone cannot lock the owner out.
export default function ChangePassword({ user }) {
  const [open, setOpen] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const [current, next] = [fd.get('current'), fd.get('next')]
    if (next === current) return setMsg(tr('The new password must be different from the current one.'))
    setBusy(true)
    setMsg('')
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current))
    } catch (error) {
      setBusy(false)
      // Here a rejected login can only mean the current password was typed wrong.
      return setMsg(['auth/invalid-credential', 'auth/wrong-password'].includes(error.code) ? tr('The current password is not right.') : authMessage(error))
    }
    try {
      await updatePassword(user, next)
      celebrate(tr('Password changed'))
      setOpen(false)
    } catch (error) {
      setMsg(authMessage(error))
    }
    setBusy(false)
  }

  if (!open) return <button className="btn-secondary mt-5 w-full text-sm" onClick={() => setOpen(true)}>{tr('Change password')}</button>

  return (
    <form className="mt-5 border-t border-slate-100 pt-4" onSubmit={submit}>
      {/* A section title, set apart from the field labels below it. */}
      <h3 className="mb-3 font-semibold">{tr('Change password')}</h3>
      <Field label={tr('Current password')}>
        <PasswordInput name="current" required autoComplete="current-password" placeholder={tr('The password you sign in with now')} />
      </Field>
      <Field label={tr('New password')}>
        <PasswordInput name="next" required minLength={6} autoComplete="new-password" placeholder={tr('At least 6 characters')} />
      </Field>
      {msg && <p role="alert" className="mb-3 text-sm text-rose-600">{msg}</p>}
      <div className="grid grid-cols-[auto_1fr] gap-3">
        <button type="button" className="btn-ghost" onClick={() => { setOpen(false); setMsg('') }}>{tr('Cancel')}</button>
        <button className="btn" disabled={busy}>{tr('Update password')}</button>
      </div>
    </form>
  )
}
