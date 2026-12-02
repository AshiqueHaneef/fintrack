import { inr } from './finance.js'
import { tr } from './i18n.js'

// Original lines, deliberately unattributed: no borrowed or misattributed quotes.
const QUOTES = [
  'Small amounts, saved often, turn into big ones.',
  'Pay yourself first. Spend what is left, not the other way round.',
  'Every rupee you track is a rupee you control.',
  'A clear EMI is a pay rise you give yourself.',
  'Wants can wait a week. Most of them disappear.',
  'You do not need more income to start. You need a plan for what you have.',
  'Money you do not see is money you do not spend. Automate the saving.',
  'One no-spend day a week is fifty-two a year.',
  'The goal is not to spend nothing. It is to spend on purpose.',
  'Debt shrinks fastest when you stop feeding it new debt.',
  'An emergency fund turns a crisis into an inconvenience.',
  'Progress beats perfect. Record today, improve tomorrow.',
]

// Same quote all day, a new one each day.
export const quoteFor = (dateStr) => tr(QUOTES[Math.floor(Date.parse(dateStr) / 864e5) % QUOTES.length])

// One encouraging line from the user's own numbers, or null when nothing honest fits.
export function nudge(summary, report) {
  const { income, expense, saved, balance } = summary
  if (income + expense + saved === 0) return tr('Fresh month. Record your first entry to start tracking.')
  if (income > 0 && saved / income >= 0.2) return tr('You have saved {n}% of your income this month. Strong.', { n: Math.round((saved / income) * 100) })
  if (income > 0 && balance < 0) return tr('You are {amount} past this month\'s income. Pause the non-essentials.', { amount: inr(-balance) })
  if (report.change !== null && report.change < 0) return tr('Spending is {n}% lower than this time last month.', { n: -report.change })
  if (report.noSpendDays >= 3) return tr('{n} no-spend days so far this month.', { n: report.noSpendDays })
  if (income > 0 && saved === 0) return tr('Nothing saved yet this month. Even a small deposit counts.')
  return null
}

// One line of encouragement for a borrowed amount, by how far along the repayment is.
export function cheer({ amount, repaid, remaining, closed }) {
  if (closed) return tr('Cleared. Well done.')
  const done = repaid / amount
  if (done === 0) return tr('The first repayment is the hardest. Any amount counts.')
  if (done >= 0.9) return tr('Almost there. {amount} and this is closed.', { amount: inr(remaining) })
  if (done >= 0.5) return tr('Halfway and past it: {n}% repaid.', { n: Math.round(done * 100) })
  return tr('{n}% repaid. Keep going.', { n: Math.round(done * 100) })
}
