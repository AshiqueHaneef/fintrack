import { save } from './firebase'
import { addMonths, toDateStr } from './lib/finance'
import { tr } from './lib/i18n'
import { celebrate } from './ui'

// Records one installment as an expense.
// Fixed doc id per EMI + month: tapping "Mark paid" twice cannot record two payments.
export function payEmi(uid, emi, installment) {
  save(
    uid,
    'transactions',
    { type: 'expense', amount: emi.amount, category: 'EMI', date: toDateStr(), note: emi.name, emiId: emi.id, emiMonth: installment.month },
    `emi_${emi.id}_${installment.month}`,
  )
  // Installments are paid in order, so paying the final month finishes the loan.
  const last = installment.month === addMonths(emi.startMonth, emi.tenureMonths - 1)
  celebrate(last ? tr('{name} fully paid', { name: emi.name }) : tr('EMI marked paid'), last ? 'big' : 'done')
}
