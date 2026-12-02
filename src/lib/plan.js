// The free / Plus plan. Pure: tested with `npm test`.
import { monthOf, toDateStr } from './finance.js'

// Used until an admin saves settings in the admin panel.
// scope = who the free limit applies to: 'selected' (only accounts the admin marks), 'all', or 'none'.
export const DEFAULT_CONFIG = { scope: 'selected', freeLimit: 25, price: 99, days: 30, upiId: '', payeeName: '' }

const addDays = (dateStr, n) => {
  const [y, m, d] = dateStr.split('-').map(Number)
  return toDateStr(new Date(y, m - 1, d + n))
}

// Where a person stands this month.
// Only entries the person adds themselves count (they carry `createdAt`); EMI payments, salary credits
// and repayments recorded by the app's own buttons never count and are never blocked.
export function planState({ config, plan, txs, today = toDateStr() }) {
  const plus = Boolean(plan?.until && plan.until >= today)
  const limited = config.scope === 'all' ? !plan?.exempt : config.scope === 'selected' && Boolean(plan?.limited)
  const unlimited = !limited || plus
  const used = txs.filter((t) => t.createdAt && monthOf(t.createdAt) === monthOf(today)).length
  const left = Math.max(0, config.freeLimit - used)
  return { plus, until: plus ? plan.until : null, unlimited, used, left, canAdd: unlimited || left > 0 }
}

// A new Plus period starts today, or stacks on top of time already paid for.
export const extendUntil = (currentUntil, today, days) => addDays(currentUntil && currentUntil > today ? currentUntil : today, days)

// Short code a payer puts in the UPI note so the payment can be matched to their account.
export const payRef = (uid) => `FT${uid.slice(0, 6).toUpperCase()}`

// Standard UPI payment link: opens any UPI app with the payee, amount and note filled in.
export const upiLink = ({ upiId, payeeName, price }, ref) =>
  `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${price}&cu=INR&tn=${encodeURIComponent(`Fintrack ${ref}`)}`
