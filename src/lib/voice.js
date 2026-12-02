// Turns a spoken phrase such as "250 food lunch" or "ചായക്ക് 20 രൂപ" into an entry draft.
// Pure and offline: plain keyword matching, no AI involved.

// First match wins, so more specific words sit above general ones.
// Malayalam lists include English words as the recogniser writes them in Malayalam script (ഫുഡ്, ലഞ്ച്).
const WORDS = [
  ['saving', 'Savings', ['saved', 'saving', 'savings', 'സമ്പാദ്യം', 'നിക്ഷേപം', 'സേവിംഗ്']],
  ['income', 'Salary', ['salary', 'ശമ്പളം', 'സാലറി']],
  ['income', 'Freelance', ['freelance', 'client', 'project', 'ഫ്രീലാൻസ്', 'ക്ലയന്റ്']],
  ['income', 'Interest', ['interest', 'പലിശ']],
  ['income', 'Other', ['received', 'income', 'credited', 'got', 'കിട്ടി']],
  ['expense', 'Groceries', ['grocery', 'groceries', 'vegetable', 'vegetables', 'milk', 'rice', 'supermarket', 'പലചരക്ക്', 'പച്ചക്കറി', 'പാൽ', 'അരി', 'ഗ്രോസറി']],
  ['expense', 'Food', ['food', 'lunch', 'dinner', 'breakfast', 'tea', 'coffee', 'snack', 'snacks', 'restaurant', 'hotel', 'swiggy', 'zomato', 'ഭക്ഷണം', 'ചായ', 'ഊണ്', 'കാപ്പി', 'ഹോട്ടൽ', 'ഫുഡ്', 'ലഞ്ച്', 'ഡിന്നർ']],
  ['expense', 'Rent', ['rent', 'വാടക', 'റെന്റ്']],
  ['expense', 'Transport', ['petrol', 'fuel', 'diesel', 'bus', 'auto', 'taxi', 'cab', 'uber', 'ola', 'train', 'metro', 'ticket', 'യാത്ര', 'പെട്രോൾ', 'ഡീസൽ', 'ബസ്', 'ബസിന്', 'ബസ്സ്', 'ബസ്സിന്', 'ഓട്ടോ', 'ടിക്കറ്റ്', 'ടാക്സി']],
  ['expense', 'Bills', ['bill', 'bills', 'electricity', 'recharge', 'internet', 'wifi', 'water', 'gas', 'ബിൽ', 'ബില്ല്', 'കറന്റ്', 'റീചാർജ്']],
  ['expense', 'Shopping', ['shopping', 'clothes', 'dress', 'shirt', 'shoes', 'amazon', 'flipkart', 'ഷോപ്പിംഗ്', 'ഡ്രസ്', 'ഷർട്ട്']],
  ['expense', 'Health', ['medicine', 'medicines', 'doctor', 'hospital', 'pharmacy', 'മരുന്ന്', 'ഡോക്ടർ', 'ആശുപത്രി']],
  ['expense', 'Entertainment', ['movie', 'cinema', 'netflix', 'game', 'സിനിമ']],
]
// "paid 500 to client" is money going out, whatever else is said.
const SPENT = ['spent', 'paid', 'pay', 'bought', 'gave', 'കൊടുത്തു', 'ചെലവ്', 'ചെലവായി', 'വാങ്ങി']
const FILLER = /^(rupees?|rs|inr|രൂപ|for|on|to|spent|paid)$/i
const MULTIPLIER = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, ആയിരം: 1e3, ലക്ഷം: 1e5 }
const NUMBER = /(₹\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k\b|thousand|lakhs?|ആയിരം|ലക്ഷം)?(\s*(?:rupees?|rs\b|രൂപ))?/gi

// Malayalam nouns take endings (ചായ -> ചായക്ക്, പെട്രോൾ -> പെട്രോളിന്), so they match on their stem.
// The stem drops a final vowel-killer or chillu letter; very short stems would match too much and are kept whole.
function says(word, key) {
  if (word === key) return true
  if (!/\P{ASCII}/u.test(key)) return false
  const stem = key.replace(/[്ൺൻർൽൾ]$/, '')
  return word.startsWith(stem.length >= 3 ? stem : key)
}

export function parseSpoken(text) {
  // Every number said, with "1.5k" / "2 lakh" expanded. The amount is the one given with a currency word,
  // otherwise the largest: in "5 kg rice 300" or "bus ticket 2 persons 40" the price is the big number.
  const numbers = [...text.matchAll(NUMBER)].map((m) => ({
    said: m[0],
    value: Number(m[2].replaceAll(',', '')) * (MULTIPLIER[(m[3] || '').toLowerCase()] || 1),
    priced: Boolean(m[1] || m[4]),
  }))
  const chosen = numbers.find((n) => n.priced) || numbers.reduce((top, n) => (!top || n.value > top.value ? n : top), null)

  const words = text.replace(chosen ? chosen.said : '', ' ').replace(/[₹.,!?]/g, ' ').split(/\s+/).filter(Boolean)
  const lower = words.map((w) => w.toLowerCase())
  const has = (keys) => keys.some((key) => lower.some((word) => says(word, key)))
  const spent = has(SPENT)
  const hit = WORDS.find(([type, , keys]) => (!spent || type === 'expense') && has(keys))
  return {
    type: hit ? hit[0] : 'expense',
    category: hit ? hit[1] : 'Other',
    amount: chosen && chosen.value > 0 ? chosen.value : null,
    note: words.filter((w) => !FILLER.test(w)).join(' ').slice(0, 80),
  }
}
