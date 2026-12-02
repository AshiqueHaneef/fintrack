import { useState } from 'react'
import { builtInReady } from '../askAi'
import { PROVIDERS, loadAiSettings, saveAiSettings } from '../lib/aiSettings'
import { tr } from '../lib/i18n'
import { Field, Segmented, celebrate } from '../ui'

// Profile section: free helper by default, or a stronger model with the user's own key.
export default function AiSettings() {
  const saved = loadAiSettings()
  const [own, setOwn] = useState(Boolean(saved))
  const [provider, setProvider] = useState(saved?.provider || 'gemini')
  const [model, setModel] = useState(saved?.model || PROVIDERS.gemini.model)
  const [saveFailed, setSaveFailed] = useState(false)

  const pickProvider = (next) => {
    setProvider(next)
    setModel(PROVIDERS[next].model)
  }

  const switchToFree = () => {
    setOwn(false)
    if (saved) {
      saveAiSettings(null)
      celebrate(tr('Key removed from this device'), 'removed')
    }
  }

  const submit = (e) => {
    e.preventDefault()
    const key = new FormData(e.target).get('key').trim()
    try {
      saveAiSettings({ provider, key, model: model.trim() || PROVIDERS[provider].model })
      celebrate(tr('AI helper updated'))
    } catch {
      // Storage can be blocked (private browsing, strict settings). Say so instead of failing silently.
      setSaveFailed(true)
    }
  }

  return (
    <div className="mt-5">
      <span className="label">{tr('AI helper')}</span>
      <Segmented options={[[false, tr('Free')], [true, tr('My own key')]]} value={own} onChange={(wantsOwn) => (wantsOwn ? setOwn(true) : switchToFree())} />

      {!own && (
        <p className="mt-2 text-sm text-slate-500">
          {tr(builtInReady ? 'Uses Google\'s free model. Nothing to set up, nothing to pay.' : 'The free helper is not switched on for this app yet.')}
        </p>
      )}

      {own && (
        <form className="mt-3" onSubmit={submit}>
          <p className="mb-3 text-sm text-slate-500">{tr('Only if you already pay for an AI service and want stronger answers. That company bills you, not this app.')}</p>
          <Field label={tr('Service')}>
            <select className="input" value={provider} onChange={(e) => pickProvider(e.target.value)}>
              {Object.entries(PROVIDERS).map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label={tr('API key from {site}', { site: PROVIDERS[provider].keysAt })}>
            <input className="input" name="key" type="password" required autoComplete="off" defaultValue={saved?.provider === provider ? saved.key : ''} key={provider} />
          </Field>
          <Field label={tr('Model')}>
            <input className="input" value={model} onChange={(e) => setModel(e.target.value)} autoComplete="off" spellCheck={false} />
          </Field>
          <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{tr('Your key stays in this browser only. Do not save it on a shared phone or computer.')}</p>
          {saveFailed && <p role="alert" className="mb-3 text-sm text-rose-600">{tr('This browser would not save the key. Turn off private browsing and try again.')}</p>}
          <button className="btn-secondary w-full">{tr('Save key')}</button>
        </form>
      )}
    </div>
  )
}
