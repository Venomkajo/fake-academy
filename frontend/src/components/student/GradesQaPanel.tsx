// The S1 Q&A panel ("Zapytaj AI o oceny" — README card S1): a question
// form plus the session's question/answer history. The backend grounds the
// model ONLY on the calling student's grades (the /grades/me rows), so the
// answer can never cite another student's data. Every ask is a fresh call —
// no cache here by design: the question itself changes every time.
import { useState, type FormEvent } from 'react'

import { apiErrorMessage } from '../../api/auth'
import { askAboutGrades } from '../../api/ai'

import { ErrorMessage } from '../common/QueryStatus'

/** One turn of the session: the question asked and the model's answer. */
interface QaTurn {
  question: string
  answer: string
}

export default function GradesQaPanel() {
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<QaTurn[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleAsk(event: FormEvent) {
    event.preventDefault()
    const text = question.trim()
    if (!text || pending) return
    setPending(true)
    setError(null)
    try {
      const { answer } = await askAboutGrades(text)
      setTurns((previous) => [...previous, { question: text, answer }])
      setQuestion('')
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="card" style={{ marginTop: '1.5rem' }}>
      <h2 style={{ marginTop: 0 }}>Zapytaj AI o oceny</h2>
      <p className="muted" style={{ margin: '0.25rem 0 0.75rem' }}>
        Model odpowiada wyłącznie na podstawie Twoich ocen widocznych powyżej
        (skala 0–100, średnia ważona z wag kategorii).
      </p>

      <form onSubmit={handleAsk} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input
          className="grade-input"
          style={{ flex: '1 1 14rem' }}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="np. Z których przedmiotów mam najniższą średnią?"
          disabled={pending}
          aria-label="Pytanie o oceny"
        />
        <button type="submit" className="btn" disabled={pending || !question.trim()}>
          {pending ? 'Generowanie…' : 'Zapytaj'}
        </button>
      </form>
      <ErrorMessage className="is-spaced">{error}</ErrorMessage>

      {/* Session history: newest on top, so the latest answer is the first
          thing under the form without scrolling. */}
      {turns.length > 0 && (
        <div style={{ marginTop: '1rem' }}>
          {turns
            .map((turn, index) => ({ turn, index }))
            .reverse()
            .map(({ turn, index }) => (
              <article key={index} className="card" style={{ marginBottom: '0.75rem' }}>
                <p className="muted" style={{ margin: '0 0 0.25rem', fontSize: '0.85rem' }}>
                  <strong>Ty:</strong> {turn.question}
                </p>
                <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                  <strong>AI:</strong> {turn.answer}
                </p>
              </article>
            ))}
        </div>
      )}
    </section>
  )
}