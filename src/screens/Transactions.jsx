import { useState } from 'react'
import { dayLabel, inr, monthOf } from '../lib/finance'
import { CategoryTile, Suggest } from '../ui'
import { tr } from '../lib/i18n'

const SIGN = { income: ['+', 'text-emerald-600'], expense: ['−', 'text-slate-900'], saving: ['→', 'text-brand'] }

export default function Transactions({ month, txs, onEdit }) {
  const [filter, setFilter] = useState('')
  const inMonth = txs.filter((t) => monthOf(t.date) === month)
  const cats = [...new Set(inMonth.map((t) => t.category))].sort()
  const rows = inMonth.filter((t) => !filter || t.category === filter).sort((a, b) => b.date.localeCompare(a.date))
  const days = Object.entries(Object.groupBy(rows, (t) => t.date))

  return (
    <div className="space-y-3 lg:max-w-3xl">
      {cats.length > 1 && (
        <select className="input" aria-label={tr('Filter by category')} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">{tr('All categories')}</option>
          {cats.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
        </select>
      )}
      {rows.length === 0 && (
        <Suggest
          title={tr('Nothing recorded this month')}
          items={[
            ['Salary', { type: 'income', category: 'Salary' }],
            ['Rent', { type: 'expense', category: 'Rent' }],
            ['Groceries', { type: 'expense', category: 'Groceries' }],
            ['Food', { type: 'expense', category: 'Food' }],
            ['Bills', { type: 'expense', category: 'Bills' }],
            ['Transport', { type: 'expense', category: 'Transport' }],
            ['Saving', { type: 'saving' }],
          ].map(([label, entry]) => [tr(label), entry])}
          onPick={onEdit}
        >
          {tr('Start with the big fixed ones, then add the rest as you spend.')}
        </Suggest>
      )}
      {days.map(([date, list]) => (
        <section key={date}>
          <h2 className="mb-1 px-1 text-sm font-semibold text-slate-500">{dayLabel(date)}</h2>
          <ul className="card divide-y divide-slate-100 py-1">
            {list.map((t) => (
              <li key={t.id}>
                <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => onEdit(t)}>
                  <CategoryTile category={t.category} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{tr(t.category)}</span>
                    {t.note && <span className="block text-sm text-slate-500">{t.note}</span>}
                  </span>
                  <span className={`font-semibold whitespace-nowrap ${SIGN[t.type][1]}`}>{SIGN[t.type][0]} {inr(t.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
