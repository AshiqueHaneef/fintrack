import {
  Briefcase, CalendarClock, Car, ChevronLeft, ChevronRight, Download, Eye, EyeOff, Film, HandCoins, HeartPulse, House,
  Landmark, ChartColumn, ArrowDownUp, Percent, PiggyBank, Plus, ReceiptText, ShoppingBag, ShoppingCart, Tag, Trash2, User, Utensils, Wallet,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { round2 } from './lib/finance'
import { tr } from './lib/i18n'

const ICONS = {
  home: House, list: ArrowDownUp, reports: ChartColumn, calendar: CalendarClock, savings: PiggyBank, plus: Plus, user: User,
  left: ChevronLeft, right: ChevronRight, download: Download,
}

export function Icon({ name, className = 'h-6 w-6' }) {
  const Glyph = ICONS[name]
  return <Glyph className={className} aria-hidden="true" strokeWidth={2} />
}

// Icon inside a soft tinted square. `tint` is a background + text colour pair.
export const Tile = ({ icon: Glyph, tint = 'bg-brand/10 text-brand' }) => (
  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tint}`}>
    <Glyph className="h-5 w-5" aria-hidden="true" strokeWidth={2} />
  </span>
)

export const Kpi = ({ icon, tint, label, value, hint }) => (
  <div className="card flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
    <Tile icon={icon} tint={tint} />
    <div className="min-w-0">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="truncate text-lg leading-tight font-bold">{value}</div>
      <div className="truncate text-xs text-slate-500">{hint}</div>
    </div>
  </div>
)

const CATEGORY = {
  Food: [Utensils, 'bg-orange-50 text-orange-600'],
  Groceries: [ShoppingCart, 'bg-lime-50 text-lime-700'],
  Rent: [House, 'bg-sky-50 text-sky-600'],
  Transport: [Car, 'bg-cyan-50 text-cyan-700'],
  Bills: [ReceiptText, 'bg-amber-50 text-amber-700'],
  Shopping: [ShoppingBag, 'bg-pink-50 text-pink-600'],
  Health: [HeartPulse, 'bg-rose-50 text-rose-600'],
  Entertainment: [Film, 'bg-purple-50 text-purple-600'],
  EMI: [Landmark, 'bg-violet-50 text-violet-600'],
  Salary: [Wallet, 'bg-emerald-50 text-emerald-600'],
  Freelance: [Briefcase, 'bg-teal-50 text-teal-700'],
  Interest: [Percent, 'bg-green-50 text-green-700'],
  Savings: [PiggyBank, 'bg-brand/10 text-brand'],
  Repayment: [HandCoins, 'bg-stone-100 text-stone-700'],
}

export function CategoryTile({ category }) {
  const [glyph, tint] = CATEGORY[category] || [Tag, 'bg-slate-100 text-slate-600']
  return <Tile icon={glyph} tint={tint} />
}

// Bottom sheet on phones, centred pop-up on desktop. The title bar stays put and only the body scrolls,
// so the scrollbar lives inside the rounded corners and Close is always reachable.
export function Sheet({ title, onClose, children }) {
  return (
    <div className="fade fixed inset-0 z-30 flex items-end justify-center bg-slate-900/40 lg:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="slide-up flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="font-display text-2xl">{title}</h2>
          <button className="btn-ghost -mr-2 py-1" onClick={onClose}>{tr('Close')}</button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-8 lg:pb-5">{children}</div>
      </div>
    </div>
  )
}

// Password box with a show / hide button. Starts hidden; any other input props pass straight through.
export function PasswordInput(props) {
  const [shown, setShown] = useState(false)
  const Glyph = shown ? EyeOff : Eye
  return (
    <span className="relative block">
      <input className="input pr-12" type={shown ? 'text' : 'password'} {...props} />
      <button type="button" className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 active:text-slate-900" aria-label={tr(shown ? 'Hide password' : 'Show password')} aria-pressed={shown} onClick={() => setShown(!shown)}>
        <Glyph className="h-5 w-5" aria-hidden="true" />
      </button>
    </span>
  )
}

// Pill switch between a few options. `options` is [[value, label], ...].
export const Segmented = ({ options, value, onChange, className = '' }) => (
  <div className={`grid gap-1 rounded-xl bg-slate-100 p-1 ${className}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    {options.map(([key, label]) => (
      <button
        key={String(key)}
        type="button"
        aria-pressed={value === key}
        className={`rounded-lg py-2 text-sm font-semibold ${value === key ? 'bg-white text-brand shadow-sm' : 'text-slate-500'}`}
        onClick={() => onChange(key)}
      >
        {label}
      </button>
    ))}
  </div>
)

export const Field = ({ label, children }) => (
  <label className="mb-3 block">
    <span className="label">{label}</span>
    {children}
  </label>
)

export const Bar = ({ value, max, className = 'bg-brand' }) => (
  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
    <div className={`h-full rounded-full ${className}`} style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%` }} />
  </div>
)

// Ring gauge for a share of a whole; the number in the middle carries the value, colour only the identity.
export function Ring({ value, max, color, label }) {
  const share = max > 0 ? Math.min(1, value / max) : 0
  const around = 2 * Math.PI * 16
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-16 w-16">
        <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="20" cy="20" r="16" fill="none" stroke="#e2e8f0" strokeWidth="4" />
          <circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${share * around} ${around}`} />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-sm font-bold">{max > 0 ? `${Math.round((value / max) * 100)}%` : '—'}</span>
      </div>
      {label && <span className="text-xs text-slate-500">{label}</span>}
    </div>
  )
}

// "▲ 12% spend vs last month" pill; arrow and words carry the meaning, not colour.
export const Change = ({ pct }) =>
  pct === null ? null : (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-600">
      {pct > 0 ? '▲' : pct < 0 ? '▼' : '•'} {tr('{n}% spend vs last month', { n: Math.abs(pct) })}
    </span>
  )

// Empty-section starter: a line of guidance and tappable ideas. `items` is [[label, payload], ...].
export const Suggest = ({ title, children, items, onPick }) => (
  <section className="rounded-2xl border border-dashed border-slate-300 p-4">
    <h3 className="font-semibold">{title}</h3>
    <p className="mt-0.5 text-sm text-slate-500">{children}</p>
    <div className="mt-3 flex flex-wrap gap-2">
      {items.map(([label, payload]) => (
        <button key={label} className="chip flex items-center gap-1 active:bg-slate-100" onClick={() => onPick(payload)}>
          <Plus className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  </section>
)

// Reads a positive rupee amount from a form field, rounded to the paisa; returns null when invalid.
export const readAmount = (fd, name = 'amount') => {
  const n = round2(Number(fd.get(name)))
  return Number.isFinite(n) && n > 0 ? n : null
}

// Feedback after an action, from anywhere.
// kind: 'done' (added / updated), 'removed' (deleted), 'big' (a milestone: loan finished, debt cleared, salary in).
export const celebrate = (msg, kind = 'done') => window.dispatchEvent(new CustomEvent('ft:success', { detail: { msg, kind, key: Date.now() } }))

const Tick = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path className="draw" d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

export function Toast() {
  const [hit, setHit] = useState(null)
  useEffect(() => {
    let timer
    const show = (e) => {
      setHit(e.detail)
      clearTimeout(timer)
      timer = setTimeout(() => setHit(null), e.detail.kind === 'big' ? 2200 : 1800)
    }
    window.addEventListener('ft:success', show)
    return () => {
      window.removeEventListener('ft:success', show)
      clearTimeout(timer)
    }
  }, [])

  // key restarts the animation when one message replaces another.
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-0 z-40">
      {hit?.kind === 'big' && (
        <div key={hit.key} className="fade flex h-full items-center justify-center bg-ink/20">
          <div className="pop flex w-64 flex-col items-center gap-4 rounded-3xl bg-white px-6 py-8 text-center shadow-2xl">
            <span className="relative flex h-20 w-20 items-center justify-center text-brand">
              <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden="true">
                <circle className="ring-draw" cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
              <Tick className="h-9 w-9" />
            </span>
            <span className="font-display text-2xl leading-tight">{hit.msg}</span>
          </div>
        </div>
      )}
      {hit && hit.kind !== 'big' && (
        <div className="absolute inset-x-0 bottom-24 flex justify-center lg:bottom-8">
          <div key={hit.key} className="toast-in flex items-center gap-2.5 rounded-full bg-ink py-2 pr-5 pl-2 text-sm font-medium text-white shadow-xl">
            {hit.kind === 'removed' ? (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500"><Trash2 className="shake h-4 w-4" aria-hidden="true" /></span>
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500"><Tick className="h-4 w-4" /></span>
            )}
            {hit.msg}
          </div>
        </div>
      )}
    </div>
  )
}
