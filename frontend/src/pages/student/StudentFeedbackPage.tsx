// Student's feedback view (the "/feedback" route, student side — README card
// S5): the lesson topics of the student's groups, each with its own "leave
// one opinion" form. One opinion per topic is the product rule — the API
// answers 409 on a second attempt, and the list marks rated topics with a
// badge fed by the same query. Anonymity is stated up front, and the form
// shows no author data — none exists on the client to begin with.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { fetchFeedbackTopics, sendFeedback } from '../../api/feedback'

import { ErrorMessage, QueryStatus } from '../../components/common/QueryStatus'

/** Format a lesson date for display, e.g. "20.11.2026". */
function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('pl-PL')
}

export default function StudentFeedbackPage() {
  const queryClient = useQueryClient()

  const topicsQuery = useQuery({
    queryKey: ['feedback_topics'],
    queryFn: fetchFeedbackTopics,
  })

  // One open form per topic: its id, or null when every form is closed.
  const [openTopicId, setOpenTopicId] = useState<number | null>(null)
  const [content, setContent] = useState('')

  const mutation = useMutation({
    mutationFn: sendFeedback,
    onSuccess: () => {
      // Refetch the list so the topic flips to "Oceniono" without a reload.
      queryClient.invalidateQueries({ queryKey: ['feedback_topics'] })
      setOpenTopicId(null)
      setContent('')
    },
  })

  if (topicsQuery.isLoading) {
    return <QueryStatus isLoading />
  }
  if (topicsQuery.isError) {
    return <ErrorMessage error={topicsQuery.error} />
  }

  const topics = topicsQuery.data ?? []

  return (
    <section>
      <h1>Opinie o zajęciach</h1>
      <p className="muted">
        Opinie są w pełni anonimowe — wykładowca widzi wyłącznie treść, temat
        i datę, bez danych autora. Do jednego tematu zajęć możesz wystawić
        tylko jedną opinię.
      </p>

      {topics.length === 0 && (
        <p className="muted">Twoje grupy nie mają jeszcze żadnych tematów zajęć.</p>
      )}

      {topics.map((topic) => {
        const isOpen = openTopicId === topic.id
        return (
          <details key={topic.id} className="card" style={{ marginBottom: '1rem' }}>
            <summary
              style={{
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'baseline',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <strong>{topic.topic}</strong>
              <span className="muted">
                · {topic.subject_name} · {formatDate(topic.lesson_date)}
              </span>
              {topic.already_rated && (
                <span
                  className="feedback-rated"
                  style={{ marginLeft: 'auto' }}
                  title="Opinia już wystawiona"
                >
                  Oceniono
                </span>
              )}
            </summary>

            {topic.already_rated ? (
              <p className="muted" style={{ marginTop: '0.5rem' }}>
                Ten temat masz już oceniony — dziękujemy za opinię.
              </p>
            ) : isOpen ? (
              <form
                className="messages-compose"
                style={{ marginTop: '0.75rem' }}
                onSubmit={(event) => {
                  event.preventDefault()
                  mutation.mutate({ topic_id: topic.id, content })
                }}
              >
                <label>
                  Twoja anonimowa opinia
                  <textarea
                    rows={4}
                    maxLength={2000}
                    required
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    placeholder="Co było wartościowe, co można poprawić?"
                  />
                </label>
                {/* 409 (already rated) lands here as a clear red line. */}
                <ErrorMessage error={mutation.isPending ? null : mutation.error} />
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn" type="submit" disabled={mutation.isPending || !content.trim()}>
                    {mutation.isPending ? 'Wysyłanie…' : 'Wyślij opinię'}
                  </button>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() => {
                      setOpenTopicId(null)
                      setContent('')
                    }}
                  >
                    Anuluj
                  </button>
                </div>
              </form>
            ) : (
              <button
                className="btn btn-ghost"
                type="button"
                style={{ marginTop: '0.5rem' }}
                onClick={() => {
                  setOpenTopicId(topic.id)
                  setContent('')
                }}
              >
                Wystaw opinię
              </button>
            )}
          </details>
        )
      })}
    </section>
  )
}