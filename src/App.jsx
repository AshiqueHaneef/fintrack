import { onAuthStateChanged, signOut } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { auth, configured, save, useCol, useDocAt, useListAt, writeAt } from './firebase'
import { addMonths, dayLabel, monthLabel, monthOf, toDateStr } from './lib/finance'
import { DEFAULT_CONFIG, planState } from './lib/plan'
import Admin from './screens/Admin'
import AiSettings from './screens/AiSettings'
import AiSheet from './screens/AiSheet'
import Auth from './screens/Auth'
import ChangePassword from './screens/ChangePassword'
import Emis from './screens/Emis'
import Home from './screens/Home'
import Reports from './screens/Reports'
import Savings from './screens/Savings'
import Transactions from './screens/Transactions'
import TxForm from './screens/TxForm'
import Upgrade from './screens/Upgrade'
import { Field, Icon, Segmented, Toast, celebrate } from './ui'
import { changeLang, lang, tr } from './lib/i18n'

const TABS = [['home', 'Home', 'home'], ['tx', 'Entries', 'list'], ['dash', 'Reports', 'reports'], ['emi', 'Debts', 'calendar'], ['save', 'Savings', 'savings']]

// Same coin as the one in index.html, so the wait looks like one continuous loader.
const Loader = () => (
  <div className="ft-loader" role="status" aria-label={tr('Loading')}>
    <div className="ft-coin">₹</div>
    <div className="ft-shadow" />
    <p>{tr('Counting your rupees…')}</p>
  </div>
)

const Center = ({ children }) => <div className="flex min-h-dvh items-center justify-center p-6 text-center text-slate-500">{children}</div>

// Applies at once and is remembered on this device. Language names stay in their own script.
const LanguageSwitch = () => (
  <div className="mt-5">
    <span className="label">{tr('Language')}</span>
    <Segmented options={[['en', 'English'], ['ml', 'മലയാളം']]} value={lang} onChange={changeLang} />
  </div>
)

// What a notification says, in the reader's language. Admins store the kind and facts, not finished text.
const noteText = (n) =>
  ({
    plus_active: [tr('Fintrack Plus is active'), tr('Unlimited entries until {date}. Thank you!', { date: n.until ? dayLabel(n.until) : '' })],
    payment_rejected: [tr('Payment could not be confirmed'), n.reason || tr('Please check the reference number and send it again.')],
    plus_removed: [tr('Fintrack Plus has ended'), tr('You are back on the free plan.')],
  })[n.kind] || [n.title || tr('Message'), n.text || '']

// The profile page: plan, name and salary, preferences, account. A full page, not a sheet,
// so the long list has room and the forms inside it are not stacked on top of the app.
function Settings({ user, settings, usage, config, pending, notes, isAdmin, onUpgrade, onAdmin }) {
  const submit = (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const salary = Math.max(0, Number(fd.get('salary')) || 0)
    const salaryDay = Math.min(31, Math.max(1, Math.round(Number(fd.get('salaryDay'))) || 1))
    save(user.uid, 'settings', { name: fd.get('name').trim(), salary, salaryDay }, 'main')
    celebrate(tr('Profile updated'))
  }
  // Opening the page is "reading" the notifications: they are marked read at once,
  // but the ones that were new stay highlighted until the page is left.
  const [fresh] = useState(() => notes.filter((n) => !n.read).map((n) => n.id))
  useEffect(() => {
    for (const { id, ...note } of notes.filter((n) => !n.read)) save(user.uid, 'notifications', { ...note, read: true }, id)
  }, [notes, user.uid])
  const latest = [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4)

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {latest.length > 0 && (
        <ul className="space-y-2">
          {latest.map((n) => (
            <li key={n.id} className={`rounded-2xl p-3 text-sm ${fresh.includes(n.id) ? 'bg-emerald-50 text-emerald-900' : 'bg-white text-slate-600'}`}>
              <div className="font-semibold">{noteText(n)[0]}</div>
              <div>{noteText(n)[1]}</div>
            </li>
          ))}
        </ul>
      )}

      {/* Accounts outside the plan see nothing about it. */}
      {(!usage.unlimited || usage.plus) && <div className="card flex items-center justify-between gap-3">
        <div className="min-w-0 text-sm">
          <div className="font-semibold">{usage.plus ? tr('Fintrack Plus') : tr('Free plan')}</div>
          <div className="text-slate-500">
            {usage.plus ? tr('Unlimited entries until {date}.', { date: dayLabel(usage.until) }) : pending ? tr('Payment under review') : tr('{used} of {limit} entries used this month', { used: usage.used, limit: config.freeLimit })}
          </div>
        </div>
        {!usage.unlimited && <button className="btn py-1.5 text-sm whitespace-nowrap" onClick={onUpgrade}>{tr(pending ? 'See status' : 'Upgrade')}</button>}
        {usage.plus && <button className="btn-secondary py-1.5 text-sm whitespace-nowrap" onClick={onUpgrade}>{tr('Extend')}</button>}
      </div>}

      <form className="card" onSubmit={submit}>
        <Field label={tr('Your name')}>
          <input className="input" name="name" maxLength={40} autoComplete="given-name" placeholder={tr('What should we call you?')} defaultValue={settings.name} />
        </Field>
        <Field label={tr('Monthly salary (₹)')}>
          <input className="input" name="salary" type="number" inputMode="decimal" step="any" min="0" defaultValue={settings.salary} />
        </Field>
        <Field label={tr('Salary credit day')}>
          <input className="input" name="salaryDay" type="number" inputMode="numeric" min="1" max="31" defaultValue={settings.salaryDay || 1} />
        </Field>
        <button className="btn w-full">{tr('Save')}</button>
      </form>
      {/* Each part brings its own top margin; the first one in a card does not need it. */}
      <div className="card [&>:first-child]:mt-0">
        <LanguageSwitch />
        <AiSettings />
        <ChangePassword user={user} />
      </div>
      {isAdmin && <button className="btn-secondary w-full text-sm" onClick={onAdmin}>Admin panel</button>}
      <p className="text-center text-sm text-slate-500">{user.email}</p>
      {/* Shown so the owner can register an account as admin in the Firebase console. */}
      <p className="text-center text-xs break-all text-slate-400 select-all">{user.uid}</p>
      <button className="btn-ghost w-full text-rose-600" onClick={() => signOut(auth)}>{tr('Sign out')}</button>
    </div>
  )
}

function Shell({ user }) {
  const uid = user.uid
  const [tab, setTab] = useState('home')
  const [month, setMonth] = useState(monthOf(toDateStr()))
  const [txForm, setTxForm] = useState(null)
  const [showAi, setShowAi] = useState(false)
  const [showUpgrade, setShowUpgrade] = useState(false)
  const [showAdmin, setShowAdmin] = useState(false)
  const txs = useCol(uid, 'transactions')
  const emis = useCol(uid, 'emis')
  const goals = useCol(uid, 'goals')
  const borrows = useCol(uid, 'borrows')
  const settingsDocs = useCol(uid, 'settings')
  const notes = useCol(uid, 'notifications')
  // Plan: shared settings, this account's plan, its payment requests, and whether it is an admin.
  const config = { ...DEFAULT_CONFIG, ...useDocAt('config/plan') }
  const plan = useDocAt(`plans/${uid}`)
  const pending = useListAt('payments', 'uid', uid).find((p) => p.status === 'pending')
  const isAdmin = Boolean(useDocAt(`admins/${uid}`))
  const name = settingsDocs?.find((d) => d.id === 'main')?.name || ''

  // Keeps a small public card (name, email, last visit) so the admin can tell accounts apart.
  useEffect(() => {
    writeAt(`profiles/${uid}`, { email: user.email, name, seenAt: toDateStr() })
  }, [uid, user.email, name])
  // A new notification announces itself once when the app opens.
  const unread = (notes || []).filter((n) => !n.read)
  const newest = unread.map((n) => n.id).sort().at(-1)
  useEffect(() => {
    const note = unread.find((n) => n.id === newest)
    // Only good news gets the big tick; anything else is a plain message.
    if (note) celebrate(noteText(note)[0], note.kind === 'plus_active' ? 'big' : 'done')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newest])

  if (!txs || !emis || !goals || !borrows || !settingsDocs || !notes) return <Loader />
  const settings = settingsDocs.find((d) => d.id === 'main') || {}
  const usage = planState({ config, plan, txs })
  // New entries go through here: over the free limit, the upgrade sheet opens instead of the form.
  // Editing an existing entry is always allowed.
  const openEntry = (tx) => (tx.id || usage.canAdd ? setTxForm(tx) : setShowUpgrade(true))
  const monthly = tab !== 'emi' && tab !== 'save' && tab !== 'you'

  return (
    <div className="mx-auto min-h-dvh max-w-md pb-24 lg:max-w-none lg:pb-10 lg:pl-56">
      <header className="sticky top-0 z-10 border-b border-slate-900/10 bg-white/90 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 lg:mx-auto lg:max-w-5xl lg:px-8 lg:py-3">
        {monthly ? (
          <div className="flex min-w-0 max-w-64 flex-1 items-center gap-1">
            <button className="shrink-0 rounded-full p-1.5 active:bg-slate-200" aria-label={tr('Previous month')} onClick={() => setMonth(addMonths(month, -1))}><Icon name="left" className="h-5 w-5" /></button>
            {/* The month name gives way first when space is tight (long labels in Malayalam). */}
            <h1 className="min-w-0 flex-1 truncate text-center font-display text-lg sm:text-xl">{monthLabel(month)}</h1>
            <button className="shrink-0 rounded-full p-1.5 active:bg-slate-200" aria-label={tr('Next month')} onClick={() => setMonth(addMonths(month, 1))}><Icon name="right" className="h-5 w-5" /></button>
          </div>
        ) : (
          <h1 className="px-1 font-display text-2xl">{tr(tab === 'emi' ? 'Debts' : tab === 'save' ? 'Savings' : 'You')}</h1>
        )}
        <div className="flex shrink-0 items-center gap-2">
          <button className="flex items-center gap-1 rounded-full bg-brand px-3 py-2 text-sm whitespace-nowrap min-[400px]:pr-4 font-semibold text-white shadow-[0_4px_12px_rgba(29,92,72,0.3)] active:bg-brand-dark" aria-label={tr('Add entry')} onClick={() => openEntry({})}>
            <Icon name="plus" className="h-4 w-4" />
            {/* Narrow phones show the plus alone; the button keeps its spoken label. */}
            <span className="max-[399px]:hidden">{tr('Add')}</span>
          </button>
          <button className="relative rounded-full border border-slate-900/10 bg-paper p-2 active:bg-slate-200" aria-label={tr('Name, salary and settings')} aria-current={tab === 'you' ? 'page' : undefined} onClick={() => setTab('you')}>
            <Icon name="user" className="h-5 w-5" />
            {unread.length > 0 && <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-rose-500" />}
          </button>
        </div>
        </div>
      </header>

      <main className="px-4 pt-4 lg:mx-auto lg:max-w-5xl lg:px-8 lg:pt-6">
        {tab === 'home' && <Home uid={uid} month={month} txs={txs} emis={emis} goals={goals} settings={settings} onOpenSettings={() => setTab('you')} onEdit={openEntry} onAskAi={() => setShowAi(true)} usage={usage} freeLimit={config.freeLimit} onUpgrade={() => setShowUpgrade(true)} />}
        {tab === 'dash' && <Reports key={month} month={month} txs={txs} emis={emis} goals={goals} />}
        {tab === 'tx' && <Transactions key={month} month={month} txs={txs} onEdit={openEntry} />}
        {tab === 'emi' && <Emis uid={uid} txs={txs} emis={emis} borrows={borrows} />}
        {tab === 'you' && <Settings user={user} settings={settings} usage={usage} config={config} pending={pending} notes={notes} isAdmin={isAdmin} onUpgrade={() => setShowUpgrade(true)} onAdmin={() => setShowAdmin(true)} />}
        {tab === 'save' && <Savings uid={uid} txs={txs} goals={goals} salary={settings.salary} onAdd={openEntry} />}
      </main>

      {/* One nav: bottom tab bar on phones, left sidebar from the lg breakpoint up. */}
      <nav className="fixed inset-x-0 bottom-0 z-20 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_24px_rgba(15,23,42,0.08)] lg:inset-y-0 lg:right-auto lg:w-56 lg:p-4 lg:shadow-[4px_0_24px_rgba(15,23,42,0.06)]">
        <div className="mb-6 hidden items-center gap-2.5 px-2 pt-1 font-bold lg:flex">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-lg text-white">₹</span>
          <span className="font-display text-xl font-normal">{tr('Fintrack')}</span>
        </div>
        <div className="mx-auto grid max-w-md grid-cols-5 lg:flex lg:flex-col lg:gap-1">
          {TABS.map(([key, label, icon]) => (
            <button
              key={key}
              aria-current={tab === key ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium lg:flex-row lg:gap-3 lg:rounded-xl lg:px-3 lg:py-2.5 lg:text-sm ${tab === key ? 'text-brand-dark lg:bg-brand/10' : 'text-slate-500 lg:hover:bg-slate-50'}`}
              onClick={() => setTab(key)}
            >
              <span className={`rounded-full px-4 py-1 lg:p-0 ${tab === key ? 'bg-brand/15 lg:bg-transparent' : ''}`}>
                <Icon name={icon} className="h-5 w-5" />
              </span>
              {tr(label)}
            </button>
          ))}
        </div>
      </nav>

      {/* Rendered before the entry form so "Edit first" opens the form on top of the conversation. */}
      {showAi && <AiSheet uid={uid} month={month} txs={txs} emis={emis} borrows={borrows} goals={goals} canAdd={usage.canAdd} onLimit={() => setShowUpgrade(true)} onEditDraft={openEntry} onClose={() => setShowAi(false)} />}
      {txForm && <TxForm uid={uid} tx={txForm} goals={goals} onClose={() => setTxForm(null)} />}
      {showUpgrade && <Upgrade user={user} name={settings.name} config={config} usage={usage} pending={pending} onClose={() => setShowUpgrade(false)} />}
      {showAdmin && isAdmin && <Admin config={config} onClose={() => setShowAdmin(false)} />}
      <Toast />
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(undefined)
  // A language or AI-helper change re-renders the whole tree so every screen picks up the new setting.
  const [, redraw] = useState(0)
  useEffect(() => {
    const onRefresh = () => redraw((n) => n + 1)
    window.addEventListener('ft:refresh', onRefresh)
    return () => window.removeEventListener('ft:refresh', onRefresh)
  }, [])
  useEffect(() => (configured ? onAuthStateChanged(auth, setUser) : undefined), [])

  if (!configured) return <Center>{tr('Firebase is not configured. Copy .env.example to .env, fill it in, then restart.')}</Center>
  if (user === undefined) return <Loader />
  return user ? <Shell key={user.uid} user={user} /> : <Auth />
}
