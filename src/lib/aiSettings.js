// A user's own AI provider key. Kept in this browser only (localStorage): it is never written to Firestore
// and never leaves the device except in requests to the provider the user picked.
export const PROVIDERS = {
  gemini: { name: 'Google Gemini', model: 'gemini-4-hydrogen', keysAt: 'aistudio.google.com' },
  claude: { name: 'Anthropic Claude', model: 'claude-opus-5-5', keysAt: 'platform.claude.com' },
  openai: { name: 'OpenAI', model: 'gpt-6.2-sol', keysAt: 'platform.openai.com' },
}

const STORAGE_KEY = 'ft:ai'

// { provider, key, model } or null when the free built-in helper is in use.
export function loadAiSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return saved && PROVIDERS[saved.provider] && saved.key ? saved : null
  } catch {
    return null
  }
}

export function saveAiSettings(settings) {
  if (settings) localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  else localStorage.removeItem(STORAGE_KEY)
  window.dispatchEvent(new Event('ft:refresh')) // screens re-read the setting
}
