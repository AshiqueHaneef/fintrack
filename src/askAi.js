import { app } from './firebase'
import { loadAiSettings } from './lib/aiSettings'
import { tr } from './lib/i18n'

// The free built-in helper is shown once it is switched on in .env (see .env.example).
export const builtInReady = Boolean(import.meta.env.DEV || import.meta.env.VITE_AI_FREE === 'on' || import.meta.env.VITE_APPCHECK_SITE_KEY)

// Free-tier Gemini model through Firebase AI Logic. Override with VITE_AI_MODEL when Google renames models.
const FREE_MODEL = import.meta.env.VITE_AI_MODEL || 'gemini-3.5-flash-lite'
let freeModel

// The AI and App Check SDKs load only when someone first asks a question, so they cost nothing on normal page loads.
async function getFreeModel() {
  if (freeModel) return freeModel
  const [{ GoogleAIBackend, getAI, getGenerativeModel }, { ReCaptchaV3Provider, initializeAppCheck }] = await Promise.all([
    import('firebase/ai'),
    import('firebase/app-check'),
  ])
  // App Check is used only when a site key is configured. Without one, AI Logic must be set to "unenforced"
  // for App Check in the Firebase console, which is acceptable on the no-billing plan (worst case: the free quota runs out).
  const siteKey = import.meta.env.VITE_APPCHECK_SITE_KEY
  if (siteKey) initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey), isTokenAutoRefreshEnabled: true })
  freeModel = getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), { model: FREE_MODEL })
  return freeModel
}

const keyRejected = () => new Error(tr('That API key was not accepted. Check it under Profile.'))
const tooMany = () => new Error(tr('Too many requests or out of credit. Try again later.'))

// POST JSON with the user's key; turn the common failures into messages a non-technical person can act on.
async function post(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).catch(() => {
    // The browser hides the real reason. OpenAI's wrong-key reply arrives this way too, so the message covers both.
    throw new Error(tr('Could not reach the AI service. Check your internet and that the key is correct.'))
  })
  const data = await res.json().catch(() => ({}))
  // Gemini reports a bad key as 400 "API key not valid".
  if (res.status === 401 || res.status === 403 || /api key/i.test(data.error?.message || '')) throw keyRejected()
  if (res.status === 429) throw tooMany()
  if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`)
  return data
}

// One caller per provider for people using their own key. Each returns the answer text.
const CALL_PROVIDER = {
  // Gemini API. Only content-type and x-goog-api-key headers: Google's browser (CORS) check rejects any other header.
  async gemini(prompt, { key, model }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
    const data = await post(url, { 'x-goog-api-key': key }, { contents: [{ parts: [{ text: prompt }] }] })
    return (data.candidates?.[0]?.content?.parts || []).map((part) => part.text || '').join('')
  },

  // OpenAI Responses API.
  async openai(prompt, { key, model }) {
    const data = await post('https://api.openai.com/v1/responses', { Authorization: `Bearer ${key}` }, { model, input: prompt })
    const parts = (data.output || []).filter((item) => item.type === 'message').flatMap((item) => item.content || [])
    return data.output_text || parts.filter((part) => part.type === 'output_text').map((part) => part.text).join('')
  },

  // Claude through the official SDK, loaded on first use. The browser flag is deliberate: the key is the user's own.
  async claude(prompt, { key, model }) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk')
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true })
    // Only the newer models take an effort level and server-side fallbacks; older ones reject the fields.
    const current = /^claude-(fable|mythos|opus|sonnet|haiku)-5/.test(model)
    const withFallback = /^claude-(fable-5-[12]|opus-5(-5)?|sonnet-5-5)$/.test(model)
    try {
      const response = await client.beta.messages.create({
        model,
        max_tokens: 16000,
        messages: [{ role: 'user', content: prompt }],
        ...(current && { output_config: { effort: 'low' } }), // a short summary of a few numbers does not need deep reasoning
        // If a safety classifier declines, the API retries on another model instead of returning nothing.
        ...(withFallback && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
      })
      if (response.stop_reason === 'refusal') throw new Error(tr('The model declined to answer this.'))
      return response.content.filter((block) => block.type === 'text').map((block) => block.text).join('')
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw keyRejected()
      if (e instanceof Anthropic.RateLimitError) throw tooMany()
      throw e
    }
  },
}

// Gives up after 40 seconds so the chat never sits on "thinking" forever.
const WAIT_MS = 40000
const orTimeout = (promise) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { kind: 'timeout' })), WAIT_MS))])

// Google's "quota used up" replies come in two flavours: a short per-minute limit that clears by itself,
// and a daily limit that only resets the next day. The screen says which one it is.
function quotaError(message) {
  const daily = /per ?day|perday|daily/i.test(message)
  const wait = Number(message.match(/retry in (\d+)/i)?.[1])
  return Object.assign(new Error('quota'), { kind: daily ? 'quota-day' : 'quota-minute', seconds: !daily && wait > 0 && wait <= 120 ? wait : null })
}

export async function askAi(prompt) {
  const own = loadAiSettings()
  if (own) return (await orTimeout(CALL_PROVIDER[own.provider](prompt, own))).trim()
  try {
    const result = await orTimeout((await getFreeModel()).generateContent(prompt))
    return result.response.text().trim()
  } catch (e) {
    // The free tier allows a limited number of questions per minute and per day, shared by all users.
    if (/429|quota|exhausted|rate.?limit/i.test(e.message)) throw quotaError(e.message)
    throw e
  }
}
