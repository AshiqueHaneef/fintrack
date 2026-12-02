import { Mic, Square, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lang, locale, tr } from './lib/i18n'

// Browser speech features: free, nothing to set up. Chrome, Edge and Safari can listen; Firefox cannot.
const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

// Mic button. Listens once in the app's language and hands back the recognised text.
// Renders nothing in browsers that cannot listen.
export function MicButton({ onText, label, className }) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const session = useRef(null)
  useEffect(() => () => session.current?.abort(), [])
  if (!Recognition) return null

  const toggle = () => {
    if (listening) return session.current.stop()
    const rec = new Recognition()
    rec.lang = locale()
    rec.onresult = (e) => onText(e.results[0][0].transcript)
    rec.onerror = (e) => setError(e.error === 'not-allowed' ? tr('Allow microphone access to use voice.') : tr('Did not catch that. Try again.'))
    rec.onend = () => setListening(false)
    session.current = rec
    setError('')
    setListening(true)
    rec.start()
  }

  return (
    <>
      <button type="button" className={`flex items-center justify-center gap-2 ${className}`} aria-pressed={listening} onClick={toggle}>
        {listening ? <Square className="h-4 w-4 text-rose-600" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        {listening ? tr('Listening… tap to stop') : label}
      </button>
      {error && <p role="alert" className="mt-1 text-sm text-rose-600">{error}</p>}
    </>
  )
}

// Reads text aloud in the app's language; tap again to stop.
export function SpeakButton({ text }) {
  const [speaking, setSpeaking] = useState(false)
  useEffect(() => () => canSpeak && speechSynthesis.cancel(), [])
  if (!canSpeak) return null
  // Voices load a moment after the page. Once known, hide the button if none speaks this language (it would stay silent).
  const voices = speechSynthesis.getVoices()
  if (voices.length && !voices.some((voice) => voice.lang.toLowerCase().startsWith(lang))) return null

  const toggle = () => {
    speechSynthesis.cancel()
    if (speaking) return setSpeaking(false)
    const says = new SpeechSynthesisUtterance(text.replaceAll('•', ''))
    says.lang = locale()
    says.onend = says.onerror = () => setSpeaking(false)
    setSpeaking(true)
    speechSynthesis.speak(says)
  }

  return (
    <button type="button" className="btn-ghost flex items-center gap-2 py-1 text-sm" onClick={toggle}>
      {speaking ? <Square className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
      {speaking ? tr('Stop') : tr('Read aloud')}
    </button>
  )
}
