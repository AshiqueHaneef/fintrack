import { builtInReady } from '../askAi'
import { save } from '../firebase'
import { loadAiSettings } from '../lib/aiSettings'
import { dailySpend, dayLabel, dayOf, dueDate, emiSummary, goalProgress, greeting, inr, monthLabel, monthOf, monthReport, monthSummary, safeToSpend, toDateStr } from '../lib/finance'
import { nudge, quoteFor } from '../lib/quotes'
import { payEmi } from '../payEmi'
import { AiOrb } from './AiSheet'
import { CategoryTile, Change, Icon, Ring, celebrate } from '../ui'
import { tr } from '../lib/i18n'

// Same colours as the Reports chart, so Spent and Saved look the same everywhere.
const SPENT = '#f47230'
const SAVED = '#00b894'
const SIGN = { income: '+', expense: '−', saving: '→' }

const Legend = ({ label, value, color }) => (
  <div>
    <div className="flex items-center gap-1.5 text-xs text-slate-500">
      <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
      {label}
    </div>
    <div className="font-semibold">{inr(value)}</div>
  </div>
)

// Small headline tile: a label, one big value, one line of context.
const Fact = ({ tone, label, value, hint }) => (
  <div className={`flex min-h-28 flex-col justify-between rounded-2xl p-4 ${tone}`}>
    <div className="text-xs font-medium tracking-wide uppercase opacity-70">{label}</div>
    <div>
      <div className="text-2xl leading-tight font-semibold">{value}</div>
      <div className="text-xs opacity-70">{hint}</div>
    </div>
  </div>
)

export default function Home({ uid, month, txs, emis, goals, settings, onOpenSettings, onEdit, onAskAi, usage, freeLimit, onUpgrade }) {
  const today = toDateStr()
  const isThisMonth = month === monthOf(today)
  const s = monthSummary(txs, month)
  const report = monthReport(txs, month, today)
  const whole = Math.max(s.income, s.expense + s.saved)
  const safe = safeToSpend(s.balance, today)
  const firstName = (settings.name || '').trim().split(/\s+/)[0]

  const days = dailySpend(txs, month)
  const peak = Math.max(1, ...days)
  const todayAt = isThisMonth ? dayOf(today) - 1 : -1
  const lastWeek = days.slice(Math.max(0, todayAt - 6), todayAt + 1).reduce((a, b) => a + b, 0)

  // Any salary credit dated this month counts, whether it came from the one-tap button or the Add form.
  const salaryPending = isThisMonth && !txs.some((t) => t.type === 'income' && t.category === 'Salary' && monthOf(t.date) === month)
  const { active, dueNow } = emiSummary(emis, txs, today)
  const emi = active[0]
  const alsoDue = dueNow.length - (emi && !emi.upToDate ? 1 : 0)

  // The goal closest to done that is not done yet; a finished one only if nothing else exists.
  const goal = goalProgress(goals, txs).sort((a, b) => (a.saved >= a.target) - (b.saved >= b.target) || b.saved / b.target - a.saved / a.target)[0]
  const recent = txs.filter((t) => monthOf(t.date) === month).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)

  const creditSalary = () => {
    save(uid, 'transactions', { type: 'income', amount: settings.salary, category: 'Salary', date: today, note: '' }, `salary_${month}`)
    celebrate(tr('Salary credited'), 'big')
  }

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <header className="col-span-full px-1">
        {isThisMonth && (
          <p className="text-sm text-slate-600">
            {tr(greeting())}
            {firstName && `, ${firstName}`} · {nudge(s, report) || dayLabel(today)}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
              {tr('Left this month')}
              <Change pct={report.change} />
            </div>
            <div className={`font-display text-7xl leading-none ${s.balance < 0 && s.income > 0 ? 'text-rose-700' : 'text-ink'}`}>{inr(s.balance)}</div>
          </div>
          <div className="flex gap-6 pb-1">
            <div>
              <div className="text-xs text-slate-500">{tr('Income')}</div>
              <div className="font-semibold">{inr(s.income)}</div>
            </div>
            <Legend label={tr('Spent')} value={s.expense} color={SPENT} />
            <Legend label={tr('Saved')} value={s.saved} color={SAVED} />
          </div>
        </div>
        {whole > 0 && (
          <div className="mt-4 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-slate-900/10" role="img" aria-label={tr('Of income: spent {spent}, saved {saved}', { spent: inr(s.expense), saved: inr(s.saved) })}>
            <div className="rounded-full" style={{ width: `${(s.expense / whole) * 100}%`, background: SPENT }} />
            <div className="rounded-full" style={{ width: `${(s.saved / whole) * 100}%`, background: SAVED }} />
          </div>
        )}
      </header>

      {salaryPending && (
        <section className="card col-span-full flex items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <div className="truncate font-medium">{settings.salary > 0 ? tr('Salary {amount} not credited yet', { amount: inr(settings.salary) }) : tr('Set your monthly salary')}</div>
            <div className="text-sm text-slate-500">
              {settings.salary > 0 ? tr('Expected {date}', { date: dayLabel(dueDate(month, settings.salaryDay || 1)) }) : tr('Once set, credit it each month in one tap')}
            </div>
          </div>
          {settings.salary > 0 ? (
            <button className="btn py-1.5 text-sm whitespace-nowrap" onClick={creditSalary}>{tr('Credit|action')}</button>
          ) : (
            <button className="btn py-1.5 text-sm whitespace-nowrap" onClick={onOpenSettings}>{tr('Set')}</button>
          )}
        </section>
      )}

      {!usage.unlimited && (
        <button className="col-span-full flex items-center justify-between gap-3 rounded-2xl border border-slate-900/10 px-4 py-2.5 text-left text-sm" onClick={onUpgrade}>
          <span className={usage.left === 0 ? 'font-semibold text-rose-700' : 'text-slate-600'}>
            {usage.left === 0 ? tr('Free entries for this month are used up') : tr('{left} of {limit} free entries left this month', { left: usage.left, limit: freeLimit })}
          </span>
          <span className="font-semibold whitespace-nowrap text-brand">{tr('Upgrade')}</span>
        </button>
      )}

      {/* Shown when the free helper is set up (see .env.example) or the user has saved their own key. */}
      {(builtInReady || loadAiSettings()) && (
        <button className="ai-entry card col-span-full flex items-center gap-3 py-3 text-left transition-transform active:scale-[0.99]" onClick={onAskAi}>
          <AiOrb />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{tr('Ask AI about your money')}</span>
            <span className="block truncate text-sm text-slate-500">{tr('Summary, where to cut, debt plan')}</span>
          </span>
          <Icon name="right" className="h-5 w-5 text-slate-400" />
        </button>
      )}

      {isThisMonth ? (
        <>
          <Fact tone="bg-ink text-white" label={tr('Today')} value={inr(days[todayAt])} hint={tr('{amount} in 7 days', { amount: inr(lastWeek) })} />
          {s.balance > 0 ? (
            <Fact tone="bg-brand text-white" label={tr('Can spend')} value={tr('{amount}/day', { amount: inr(safe.perDay) })} hint={tr(safe.daysLeft > 1 ? '{n} days left' : '{n} day left', { n: safe.daysLeft })} />
          ) : s.income > 0 ? (
            <Fact tone="bg-rose-700 text-white" label={tr('Over by')} value={inr(-s.balance)} hint={tr('past this month\'s income')} />
          ) : (
            // No income yet (salary not credited): a negative balance is expected, so no alarm colour.
            <Fact tone="bg-brand text-white" label={tr('Spent so far')} value={inr(s.expense)} hint={tr('no income recorded yet')} />
          )}
        </>
      ) : (
        <>
          <Fact tone="bg-ink text-white" label={tr('Daily average')} value={inr(report.dailyAvg)} hint={tr('over {n} days', { n: report.days })} />
          <Fact tone="bg-brand text-white" label={tr('No-spend days')} value={report.noSpendDays} hint={tr('of {n}', { n: report.days })} />
        </>
      )}

      <section className="card flex min-h-28 flex-col justify-between">
        <div className="text-xs font-medium tracking-wide text-slate-500 uppercase">{tr('Next EMI')}</div>
        {emi ? (
          <div>
            <div className="truncate font-semibold">{emi.emi.name}</div>
            <div className={`text-sm ${emi.next.status === 'overdue' ? 'font-semibold text-rose-600' : 'text-slate-500'}`}>
              {inr(emi.emi.amount)} · {tr(emi.next.status === 'overdue' ? 'overdue {date}' : 'due {date}', { date: dayLabel(emi.next.due) })}
            </div>
            <button className="btn-secondary mt-2 w-full py-1.5 text-sm" disabled={emi.upToDate} onClick={() => payEmi(uid, emi.emi, emi.next)}>
              {tr(!emi.started ? 'Not started yet' : emi.upToDate ? 'Paid for this month' : 'Mark paid')}
            </button>
            {alsoDue > 0 && <div className="mt-1 text-center text-xs text-slate-500">{tr('+{n} more due, see Debts', { n: alsoDue })}</div>}
          </div>
        ) : (
          <div className="text-sm text-slate-500">{tr('No EMIs running.')}</div>
        )}
      </section>

      <section className="card flex min-h-28 flex-col justify-between">
        <div className="text-xs font-medium tracking-wide text-slate-500 uppercase">{tr('Goal')}</div>
        {goal ? (
          <div>
            <div className="flex items-center gap-3">
              <Ring value={goal.saved} max={goal.target} color={SAVED} />
              <div className="min-w-0 truncate font-semibold">{goal.name}</div>
            </div>
            <div className="mt-2 text-sm text-slate-500">{tr('{saved} of {target}', { saved: inr(goal.saved), target: inr(goal.target) })}</div>
          </div>
        ) : (
          <div className="text-sm text-slate-500">{tr('No goal yet. Add one in Savings.')}</div>
        )}
      </section>

      <section className="card col-span-2 lg:self-start">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">{tr('Day by day')}</h2>
          <span className="text-sm text-slate-500">{tr('{amount} spent', { amount: inr(s.expense) })}</span>
        </div>
        <div className="flex h-20 items-end gap-[2px]" role="img" aria-label={tr('Spending for each day of {month}', { month: monthLabel(month) })}>
          {days.map((spent, i) => (
            <span
              key={i}
              title={`${i + 1}: ${inr(spent)}`}
              className={`flex-1 rounded-t-[3px] ${spent === 0 ? 'bg-slate-200' : i === todayAt ? 'bg-brand' : 'bg-brand/35'}`}
              style={{ height: spent ? `${Math.max(8, (spent / peak) * 100)}%` : 2 }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-400">
          <span>1</span>
          <span>{Math.ceil(days.length / 2)}</span>
          <span>{days.length}</span>
        </div>
      </section>

      <section className="card col-span-2">
        <h2 className="mb-1 font-semibold">{tr('Recent')}</h2>
        {recent.length === 0 && <p className="py-4 text-sm text-slate-500">{tr('Nothing recorded this month. Tap Add to record an entry.')}</p>}
        <ul className="divide-y divide-slate-100">
          {recent.map((t) => (
            <li key={t.id}>
              <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => onEdit(t)}>
                <CategoryTile category={t.category} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{t.note || tr(t.category)}</span>
                  <span className="block text-sm text-slate-500">{tr(t.category)} · {dayLabel(t.date)}</span>
                </span>
                <span className={`font-semibold whitespace-nowrap ${t.type === 'income' ? 'text-emerald-700' : ''}`}>{SIGN[t.type]} {inr(t.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {isThisMonth && <p className="col-span-full px-2 py-2 font-display text-xl leading-snug text-slate-500 italic">{quoteFor(today)}</p>}
    </div>
  )
}
