import { ArrowUp, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { askAi } from '../askAi'
import { save } from '../firebase'
import { aiContext, aiPrompt, readAiReply } from '../lib/ai'
import { PROVIDERS, loadAiSettings } from '../lib/aiSettings'
import { dayLabel, inr, monthLabel, toDateStr } from '../lib/finance'
import { lang, tr } from '../lib/i18n'
import { CategoryTile, celebrate } from '../ui'
import { MicButton, SpeakButton } from '../Voice'

const STARTERS = ['Summarise my month', 'Where can I cut spending?', 'How do I clear my debts faster?', 'Add 250 for lunch today']
const TYPE_LABEL = { expense: 'Expense', income: 'Credit', saving: 'Saving' }
// What to say when the helper cannot answer for a known reason: [title, what to do].
const LIMIT_TEXT = {
  'quota-minute': ['Too many questions right now', 'The free AI helper is busy. Wait a minute and ask again.'],
  'quota-day': ["Today's free AI questions are used up", 'The free AI helper is shared by everyone and has a daily limit. It comes back tomorrow.'],
  timeout: ['The AI took too long to answer', 'Check your internet and ask again.'],
}

// The spinning ring is the "AI is working" signal: slow when idle, fast while an answer is on its way.
export const AiOrb = ({ busy, size = 'h-10 w-10' }) => (
  <span className={`ai-orb ${busy ? 'ai-orb-busy' : ''} ${size}`}>
    <Sparkles className="relative z-10 h-1/2 w-1/2" aria-hidden="true" />
  </span>
)

// A small conversation about one month. Opens from Home; the conversation itself is not saved.
// The AI can draft new entries, but only the person's tap on Add writes one. It cannot edit or delete.
export default function AiSheet({ uid, month, txs, emis, borrows, goals, canAdd, onLimit, onEditDraft, onClose }) {
  const [chat, setChat] = useState([]) // [{ question, answer?, error?, limit?, drafts?: [{ ...entry, state }] }]
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const scroller = useRef(null)
  // Keep the newest message in view. Only the conversation area scrolls; the page behind stays still.
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [chat, busy])

  const ask = async (text) => {
    const asked = text.trim()
    if (!asked || busy) return
    setBusy(true)
    setQuestion('')
    setChat((all) => [...all, { question: asked }])
    let reply
    try {
      const read = readAiReply(await askAi(aiPrompt(asked, aiContext({ month, txs, emis, borrows, goals }), lang)))
      reply = read.kind === 'add' ? { drafts: read.entries.map((entry) => ({ ...entry, state: 'pending' })) } : { answer: read.text }
    } catch (e) {
      // Limits and timeouts get their own plain-language card. Anything else: our own messages are short and shown whole,
      // long SDK messages are cut to their first sentence (the rest is a URL).
      reply = e.kind ? { limit: { kind: e.kind, seconds: e.seconds } } : { error: e.message.length > 160 ? e.message.split('. ')[0] : e.message }
    }
    setChat((all) => all.map((turn, i) => (i === all.length - 1 ? { ...turn, ...reply } : turn)))
    setBusy(false)
  }

  // What happens to one drafted entry: 'added' writes it, 'edited' hands it to the normal form, 'dismissed' drops it.
  const settle = (turnAt, draftAt, state) => {
    const { state: _was, ...entry } = chat[turnAt].drafts[draftAt]
    // Over the free limit: show the upgrade sheet and leave the draft waiting.
    if (state === 'added' && !canAdd) return onLimit()
    if (state === 'added') {
      save(uid, 'transactions', { ...entry, createdAt: toDateStr() })
      celebrate(tr(`${TYPE_LABEL[entry.type]} added`))
    }
    if (state === 'edited') onEditDraft(entry)
    setChat((all) => all.map((turn, t) => (t !== turnAt ? turn : { ...turn, drafts: turn.drafts.map((d, i) => (i === draftAt ? { ...d, state } : d)) })))
  }

  return (
    <div className="fade fixed inset-0 z-30 flex items-end justify-center bg-slate-900/40 lg:items-center" onClick={onClose}>
      {/* Three fixed rows: header, conversation (the only part that scrolls), input. */}
      <div role="dialog" aria-modal="true" aria-label={tr('Ask AI')} className="slide-up flex h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-[80dvh] lg:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-5 py-3">
          <AiOrb busy={busy} />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl leading-tight">{tr('Ask AI')}</h2>
            <div className="truncate text-xs text-slate-500">{tr('About {month}', { month: monthLabel(month) })}</div>
          </div>
          <button className="btn-ghost -mr-2 py-1" onClick={onClose}>{tr('Close')}</button>
        </div>

        <div ref={scroller} className="thin-scroll min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4">
          <p className="text-xs text-slate-500">{tr('Sends this month\'s totals and what you type to {provider}. No names, notes or email.', { provider: PROVIDERS[loadAiSettings()?.provider || 'gemini'].name })}</p>

      {chat.length === 0 && (
        <div className="space-y-2">
          {STARTERS.map((starter, i) => (
            <button key={starter} className="ai-line flex w-full items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-left text-sm font-medium active:bg-slate-50" style={{ animationDelay: `${i * 90}ms` }} onClick={() => ask(tr(starter))}>
              {tr(starter)}
              <ArrowUp className="h-4 w-4 rotate-45 text-slate-400" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      <div className="space-y-3" aria-live="polite">
        {chat.map((turn, i) => (
          <div key={i} className="space-y-2">
            <p className="ai-line ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2 text-sm text-white">{turn.question}</p>
            {turn.answer && (
              <div className="max-w-[92%] rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-800">
                {/* Each point slides in a beat after the one before it. */}
                {turn.answer.split('\n').filter(Boolean).map((line, n) => (
                  <p key={n} className="ai-line py-0.5" style={{ animationDelay: `${n * 140}ms` }}>{line}</p>
                ))}
                <div className="mt-1 flex justify-end"><SpeakButton text={turn.answer} /></div>
              </div>
            )}
            {turn.drafts?.map((draft, d) => (
              <div key={d} className="ai-line max-w-[92%] rounded-2xl rounded-bl-md border border-slate-200 p-3" style={{ animationDelay: `${d * 140}ms` }}>
                <div className="flex items-center gap-3">
                  <CategoryTile category={draft.category} />
                  <div className="min-w-0">
                    <div className="font-semibold">{inr(draft.amount)} · {tr(draft.category)}</div>
                    <div className="truncate text-sm text-slate-500">{tr(TYPE_LABEL[draft.type])} · {dayLabel(draft.date)}{draft.note && ` · ${draft.note}`}</div>
                  </div>
                </div>
                {draft.state === 'pending' ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className="btn flex-1 py-1.5 text-sm whitespace-nowrap" onClick={() => settle(i, d, 'added')}>{tr('Add')}</button>
                    <button className="btn-secondary py-1.5 text-sm" onClick={() => settle(i, d, 'edited')}>{tr('Edit first')}</button>
                    <button className="btn-ghost py-1.5 text-sm" onClick={() => settle(i, d, 'dismissed')}>{tr('Cancel')}</button>
                  </div>
                ) : (
                  <p className={`mt-2 text-sm font-semibold ${draft.state === 'added' ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {tr(draft.state === 'added' ? 'Added to your entries' : draft.state === 'edited' ? 'Opened in the form' : 'Not added')}
                  </p>
                )}
              </div>
            ))}
            {turn.limit && (
              <div role="alert" className="ai-line max-w-[92%] rounded-2xl rounded-bl-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <div className="font-semibold">{tr(LIMIT_TEXT[turn.limit.kind][0])}</div>
                <p className="mt-0.5">
                  {turn.limit.seconds ? tr('Please wait about {n} seconds and ask again.', { n: turn.limit.seconds }) : tr(LIMIT_TEXT[turn.limit.kind][1])}
                </p>
                {turn.limit.kind !== 'timeout' && <p className="mt-2 text-amber-800">{tr('Everything else in the app still works. You can also use your own AI key under Profile.')}</p>}
              </div>
            )}
            {turn.error && (
              <p role="alert" className="ai-line max-w-[92%] rounded-2xl rounded-bl-md bg-rose-50 px-4 py-3 text-sm break-words text-rose-700">
                {tr('The AI helper is not available right now.')} <span className="text-rose-500">{turn.error}</span>
              </p>
            )}
          </div>
        ))}
        {busy && (
          <div className="flex w-fit items-center gap-1.5 rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3.5" aria-label={tr('Thinking…')}>
            <span className="ai-dot" />
            <span className="ai-dot" style={{ animationDelay: '0.15s' }} />
            <span className="ai-dot" style={{ animationDelay: '0.3s' }} />
          </div>
        )}
      </div>
          {chat.some((turn) => turn.answer) && <p className="text-xs text-slate-500">{tr('AI can be wrong. Check the numbers before acting on this.')}</p>}
        </div>

        <div className="shrink-0 border-t border-slate-100 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(question) }}>
            <input className="input min-w-0 rounded-full px-4" aria-label={tr('Your question')} placeholder={tr('Ask, or say: add 250 for lunch')} maxLength={200} value={question} onChange={(e) => setQuestion(e.target.value)} />
            <button className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-transform active:scale-90 disabled:opacity-40" aria-label={tr('Ask')} disabled={busy || !question.trim()}>
              <ArrowUp className="h-5 w-5" aria-hidden="true" />
            </button>
          </form>
          <MicButton className="btn-ghost mt-1 py-1 text-sm" label={tr('Ask by voice')} onText={ask} />
        </div>
      </div>
    </div>
  )
}
