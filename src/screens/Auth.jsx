import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth'
import { useState } from 'react'
import { auth, save } from '../firebase'
import { Field } from '../ui'

export default function Auth() {
  const [isNew, setIsNew] = useState(false)
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (fn) => {
    setBusy(true)
    setMsg('')
    try {
      await fn()
    } catch (e) {
      setMsg(e.message)
    }
    setBusy(false)
  }

  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const password = fd.get('password')
    run(async () => {
      if (!isNew) return signInWithEmailAndPassword(auth, email, password)
      const { user } = await createUserWithEmailAndPassword(auth, email, password)
      save(user.uid, 'settings', { name: fd.get('name').trim() }, 'main')
    })
  }

  const reset = () => {
    if (!email) return setMsg('Enter your email first.')
    run(async () => {
      await sendPasswordResetEmail(auth, email)
      setMsg('Password reset email sent.')
    })
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center p-6">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-2xl font-bold text-white">₹</div>
        <h1 className="font-display text-4xl">Fintrack</h1>
        <p className="text-slate-500">Salary, expenses, EMIs and savings in one place</p>
      </div>
      <form onSubmit={submit} className="card">
        {isNew && (
          <Field label="Your name">
            <input className="input" name="name" required maxLength={40} autoComplete="given-name" />
          </Field>
        )}
        <Field label="Email">
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input className="input" type="password" name="password" required minLength={6} autoComplete={isNew ? 'new-password' : 'current-password'} />
        </Field>
        {msg && <p role="alert" className="mb-3 text-sm text-rose-600">{msg}</p>}
        <button className="btn w-full" disabled={busy}>{isNew ? 'Create account' : 'Sign in'}</button>
      </form>
      <button className="btn-ghost mt-3" onClick={() => setIsNew(!isNew)}>
        {isNew ? 'Have an account? Sign in' : 'New here? Create account'}
      </button>
      {!isNew && <button className="btn-ghost text-sm" onClick={reset}>Forgot password?</button>}
    </div>
  )
}
