// The shared W9 panel (README card W9): a "Podsumuj AI" button that calls
// one of the /ai/…/summary endpoints and shows loading / result / error in
// one place. Reused by the teacher's grade sheet, the teacher's feedback
// view and the message-thread view.
import { useState } from 'react'

import { apiErrorMessage } from '../../api/auth'
import { type AiSummary } from '../../api/ai'

import { ErrorMessage } from './QueryStatus'

interface AiSummaryPanelProps {
  /** What gets summarized — for the button label and aria text. */
  subject: string
  /** Calls the right summary endpoint for where this panel sits. */
  summarize: () => Promise<AiSummary>
  /** Extra classes / styles for the wrapping card. */
  className?: string
}

/**
 * Button + result box for one AI summary. Local state only — the summary
 * lives until the user navigates away (or asks again); no cache anywhere.
 */
export default function AiSummaryPanel({ subject, summarize, className }: AiSummaryPanelProps) {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<AiSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleSummarize() {
    setPending(true)
    setError(null)
    try {
      setResult(await summarize())
    } catch (err) {
      setResult(null)
      setError(apiErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className={className ?? 'card'} style={{ marginTop: '1rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: '1rem' }}>Podsumowanie AI</h2>
        <button
          type="button"
          className="btn"
          onClick={handleSummarize}
          disabled={pending}
          style={{ marginLeft: 'auto' }}
        >
          {pending ? 'Generowanie…' : 'Podsumuj AI'}
        </button>
      </div>
      <p className="muted" style={{ margin: '0.5rem 0' }}>
        {result && pending
          ? 'Odświeżanie podsumowania…'
          : pending
            ? 'AI analizuje dane — to może chwilę potrwać…'
            : `Model pracuje wyłącznie na danych widocznych na tym ekranie${subject ? ` (${subject})` : ''}.`}
      </p>
      <ErrorMessage small>{error}</ErrorMessage>
      {result && (
        <div style={{ whiteSpace: 'pre-wrap' }}>
          {result.summary}
        </div>
      )}
    </section>
  )
}