import { ArrowDownLeft, ArrowUpRight, PiggyBank, Wallet } from 'lucide-react'
import { useState } from 'react'
import { addMonths, dayLabel, emiState, inr, monthLabel, monthOf, monthReport, monthSummary, toCsv } from '../lib/finance'
import { Bar, CategoryTile, Change, Icon, Ring, Tile } from '../ui'

// Fixed colour per series (validated colourblind-safe set); text stays in normal ink.
const SERIES = [
  ['income', 'Income', '#257de0'],
  ['expense', 'Spent', '#f47230'],
  ['saved', 'Saved', '#00b894'],
]

const pct = (part, whole) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—')

const Kpi = ({ icon, tint, label, value, hint }) => (
  <div className="card flex items-center gap-3">
    <Tile icon={icon} tint={tint} />
    <div className="min-w-0">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="truncate text-lg leading-tight font-bold">{inr(value)}</div>
      <div className="truncate text-xs text-slate-500">{hint}</div>
    </div>
  </div>
)

const Row = ({ label, children }) => (
  <div className="flex items-baseline justify-between gap-3 py-2 text-sm">
    <dt className="text-slate-500">{label}</dt>
    <dd className="text-right font-medium">{children}</dd>
  </div>
)

function download(name, text) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}

export default function Reports({ month, txs, emis, goals }) {
  const data = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(month, i - 5)
    return { month: m, ...monthSummary(txs, m) }
  })
  const [picked, setPicked] = useState(month)
  const shown = data.find((d) => d.month === picked)
  const now = data[5]
  const report = monthReport(txs, month)
  const inMonth = txs.filter((t) => monthOf(t.date) === month)
  const peak = Math.max(1, ...data.flatMap((d) => [d.income, d.expense, d.saved]))
  const freelance = data.map((d) => ({ month: d.month, amount: d.bySource.find(([source]) => source === 'Freelance')?.[1] || 0 }))
  const freelanceTotal = freelance.reduce((sum, f) => sum + f.amount, 0)
  const freelancePeak = Math.max(1, ...freelance.map((f) => f.amount))
  const upcoming = emis
    .map((emi) => ({ emi, next: emiState(emi, txs).next }))
    .filter((x) => x.next)
    .sort((a, b) => a.next.due.localeCompare(b.next.due))
    .slice(0, 3)
  const goalRows = goals
    .map((g) => ({ ...g, saved: txs.filter((t) => t.goalId === g.id).reduce((sum, t) => sum + t.amount, 0) }))
    .sort((a, b) => b.saved / b.target - a.saved / a.target)
    .slice(0, 3)

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="grid grid-cols-2 gap-4 lg:col-span-3 lg:grid-cols-4">
        <Kpi icon={ArrowDownLeft} tint="bg-blue-50 text-blue-600" label="Income" value={now.income} hint={`${report.entries} entries`} />
        <Kpi icon={ArrowUpRight} tint="bg-orange-50 text-orange-600" label="Spent" value={now.expense} hint={`${pct(now.expense, now.income)} of income`} />
        <Kpi icon={PiggyBank} tint="bg-emerald-50 text-emerald-600" label="Saved" value={now.saved} hint={`${pct(now.saved, now.income)} of income`} />
        <Kpi icon={Wallet} tint="bg-slate-100 text-slate-700" label="Balance" value={now.balance} hint="left this month" />
      </div>

      <section className="card lg:col-span-2">
        <h2 className="mb-3 font-semibold">Cash flow, last 6 months</h2>
        <div className="flex h-36 items-stretch gap-1 border-b border-slate-200 lg:h-48">
          {data.map((d) => (
            <button
              key={d.month}
              aria-pressed={picked === d.month}
              aria-label={`${monthLabel(d.month)}: income ${inr(d.income)}, spent ${inr(d.expense)}, saved ${inr(d.saved)}`}
              title={`${monthLabel(d.month)}\nIncome ${inr(d.income)}\nSpent ${inr(d.expense)}\nSaved ${inr(d.saved)}`}
              className={`flex flex-1 items-end justify-center gap-0.5 rounded-t-lg px-1 ${picked === d.month ? 'bg-slate-100' : ''}`}
              onClick={() => setPicked(d.month)}
            >
              {SERIES.map(([key, , color]) => (
                <span key={key} className="w-full max-w-3 rounded-t-[4px] lg:max-w-5" style={{ height: `${(d[key] / peak) * 100}%`, minHeight: d[key] > 0 ? 2 : 0, background: color }} />
              ))}
            </button>
          ))}
        </div>
        <div className="mt-1 flex gap-1 text-center text-xs text-slate-500">
          {data.map((d) => (
            <span key={d.month} className={`flex-1 ${picked === d.month ? 'font-bold text-slate-900' : ''}`}>{monthLabel(d.month).slice(0, 3)}</span>
          ))}
        </div>
        <ul className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-sm">
          {SERIES.map(([key, label, color]) => (
            <li key={key}>
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
                {label}
              </span>
              <span className="font-semibold">{inr(shown[key])}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">{monthLabel(shown.month)} · tap a month to switch</p>
      </section>

      <section className="card flex flex-col">
        <h2 className="mb-3 font-semibold">Share of income</h2>
        <div className="grid grid-cols-3 lg:my-auto">
          <Ring label="Spent" value={now.expense} max={now.income} color="#f47230" />
          <Ring label="Saved" value={now.saved} max={now.income} color="#00b894" />
          <Ring label="EMIs" value={now.emi} max={now.income} color="#6a4ce2" />
        </div>
      </section>

      <section className="card">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="font-semibold">Monthly report</h2>
          <Change pct={report.change} />
        </div>
        <dl className="divide-y divide-slate-100">
          <Row label="Top category">{now.byCategory[0] ? `${now.byCategory[0][0]} · ${inr(now.byCategory[0][1])}` : '—'}</Row>
          <Row label="Biggest expense">{report.biggest ? `${report.biggest.note || report.biggest.category} · ${inr(report.biggest.amount)}` : '—'}</Row>
          <Row label="Daily average">{inr(report.dailyAvg)}</Row>
          <Row label="No-spend days">{report.noSpendDays} of {report.days}</Row>
        </dl>
        <button className="btn-secondary mt-3 flex w-full items-center justify-center gap-2 text-sm" disabled={inMonth.length === 0} onClick={() => download(`finance-${month}.csv`, toCsv(inMonth))}>
          <Icon name="download" className="h-4 w-4" />
          Download CSV
        </button>
      </section>

      <section className="card">
        <h2 className="mb-1 font-semibold">Upcoming EMIs</h2>
        {upcoming.length === 0 && <p className="py-2 text-sm text-slate-500">No EMIs running.</p>}
        <ul className="divide-y divide-slate-100">
          {upcoming.map(({ emi, next }) => (
            <li key={emi.id} className="flex items-center gap-3 py-2.5">
              <CategoryTile category="EMI" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{emi.name}</div>
                <div className={`text-sm ${next.status === 'overdue' ? 'font-semibold text-rose-600' : 'text-slate-500'}`}>
                  {next.status === 'overdue' ? 'Overdue' : 'Due'} {dayLabel(next.due)}
                </div>
              </div>
              <span className="font-semibold whitespace-nowrap">{inr(emi.amount)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Goals</h2>
        {goalRows.length === 0 && <p className="text-sm text-slate-500">No goals yet. Add one in Savings.</p>}
        <ul className="space-y-3">
          {goalRows.map((g) => (
            <li key={g.id}>
              <div className="mb-1 flex justify-between gap-3 text-sm">
                <span className="truncate">{g.name}</span>
                <span className="font-medium whitespace-nowrap">{pct(g.saved, g.target)}</span>
              </div>
              <Bar value={g.saved} max={g.target} className="bg-emerald-500" />
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Income by source</h2>
        {now.bySource.length === 0 && <p className="text-sm text-slate-500">No income recorded in {monthLabel(month)}.</p>}
        <ul className="space-y-3">
          {now.bySource.map(([source, amount]) => (
            <li key={source} className="flex items-center gap-3">
              <CategoryTile category={source} />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span>{source}</span>
                  <span className="font-medium whitespace-nowrap">{inr(amount)} · {pct(amount, now.income)}</span>
                </div>
                <Bar value={amount} max={now.bySource[0][1]} className="bg-[#257de0]" />
              </div>
            </li>
          ))}
        </ul>

        <h3 className="mt-5 mb-2 border-t border-slate-100 pt-4 text-sm font-semibold">Freelance, last 6 months</h3>
        <div className="flex h-16 items-end gap-2" role="img" aria-label={`Freelance earnings: ${freelance.map((f) => `${monthLabel(f.month)} ${inr(f.amount)}`).join(', ')}`}>
          {freelance.map((f) => (
            <div key={f.month} className="flex h-full flex-1 flex-col justify-end" title={`${monthLabel(f.month)}: ${inr(f.amount)}`}>
              <div className={`rounded-t-[4px] ${f.amount ? 'bg-[#257de0]' : 'bg-slate-200'}`} style={{ height: f.amount ? `${Math.max(8, (f.amount / freelancePeak) * 100)}%` : 2 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2 text-center text-xs text-slate-500">
          {freelance.map((f) => <span key={f.month} className="flex-1">{monthLabel(f.month).slice(0, 3)}</span>)}
        </div>
        <dl className="mt-2 divide-y divide-slate-100">
          <Row label="This month">{inr(freelance[5].amount)}</Row>
          <Row label="6-month total">{inr(freelanceTotal)}</Row>
          <Row label="Monthly average">{inr(freelanceTotal / 6)}</Row>
        </dl>
      </section>

      <section className="card lg:col-span-2">
        <h2 className="mb-3 font-semibold">Spending by category</h2>
        {now.byCategory.length === 0 && <p className="text-sm text-slate-500">No expenses in {monthLabel(month)}.</p>}
        <ul className="grid gap-x-8 gap-y-3">
          {now.byCategory.map(([cat, amount]) => (
            <li key={cat} className="flex items-center gap-3">
              <CategoryTile category={cat} />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span>{cat}</span>
                  <span className="font-medium whitespace-nowrap">{inr(amount)} · {pct(amount, now.expense)}</span>
                </div>
                <Bar value={amount} max={now.byCategory[0][1]} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
