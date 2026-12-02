// Tiny translation layer. English text is the key: tr('Save') returns the Malayalam for 'Save'
// when Malayalam is on, and falls back to the English itself when a translation is missing.
import ml from './ml.js'

function stored() {
  try {
    return localStorage.getItem('ft:lang')
  } catch {
    return null // no storage (tests, private mode): stay on English
  }
}

export let lang = stored() === 'ml' ? 'ml' : 'en'
// Tells screen readers and the browser which language the page is in from the first paint.
if (typeof document !== 'undefined') document.documentElement.lang = lang

// Screens re-render through the 'ft:refresh' event that App listens for.
export function changeLang(next) {
  lang = next
  try {
    localStorage.setItem('ft:lang', next)
  } catch {
    // the choice still applies for this visit
  }
  document.documentElement.lang = next
  window.dispatchEvent(new Event('ft:refresh'))
}

export const locale = () => (lang === 'ml' ? 'ml-IN' : 'en-IN')

// Example: tr('Repay {person}', { person: 'Ravi' })
// A key may carry a hint after '|' when one English word needs two translations: tr('Credit|action') shows 'Credit' in English.
export function tr(text, vars) {
  let out = (lang === 'ml' && ml[text]) || text.split('|')[0]
  if (vars) for (const [name, value] of Object.entries(vars)) out = out.replaceAll(`{${name}}`, value)
  return out
}
