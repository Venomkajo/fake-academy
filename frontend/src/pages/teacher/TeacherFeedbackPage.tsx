// Teacher's feedback view (the "/feedback" route, teacher side — README card
// W7): the anonymous opinions students left about the caller's lessons,
// grouped by subject, one card per opinion. Only content, topic and dates
// are shown — the API response carries no author data, so there is nothing
// here or in the network tab that could identify a student.
import { useQuery } from '@tanstack/react-query'

import { fetchTeacherFeedback, type TeacherFeedback } from '../../api/feedback'

import { ErrorMessage, QueryStatus } from '../../components/common/QueryStatus'
import AiSummaryPanel from '../../components/common/AiSummaryPanel'

import { summarizeFeedback } from '../../api/ai'

/** One subject group of the list: its name and the opinions about its lessons. */
interface SubjectGroup {
  subject: string
  feedback: TeacherFeedback[]
}

/** Group the flat feedback list by subject name, keeping the API's order inside. */
function groupBySubject(feedback: TeacherFeedback[]): SubjectGroup[] {
  const groups = new Map<string, SubjectGroup>()
  for (const row of feedback) {
    if (!groups.has(row.subject_name)) {
      groups.set(row.subject_name, { subject: row.subject_name, feedback: [] })
    }
    groups.get(row.subject_name)!.feedback.push(row)
  }
  return [...groups.values()]
}

/** Format a lesson or timestamp date for display, e.g. "20.11.2026". */
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pl-PL')
}

export default function TeacherFeedbackPage() {
  const feedbackQuery = useQuery({
    queryKey: ['feedback_teaching'],
    queryFn: fetchTeacherFeedback,
  })

  if (feedbackQuery.isLoading) {
    return <QueryStatus isLoading />
  }
  if (feedbackQuery.isError) {
    return <ErrorMessage error={feedbackQuery.error} />
  }

  const feedback = feedbackQuery.data ?? []
  const groups = groupBySubject(feedback)

  return (
    <section>
      <h1>Opinie o moich zajęciach</h1>
      <p className="muted">
        Opinie studentów są anonimowe — widzisz wyłącznie treść, temat zajęć
        i datę wystawienia.
      </p>

      {groups.length === 0 && (
        <p className="muted">Nie masz jeszcze żadnych opinii o swoich zajęciach.</p>
      )}

      {groups.map((group) => (
        <div key={group.subject} style={{ marginTop: '1.5rem' }}>
          <h2 style={{ fontSize: '1.1rem' }}>{group.subject}</h2>
          {group.feedback.map((row) => (
            <article key={row.id} className="card" style={{ marginBottom: '0.75rem' }}>
              <p className="muted feedback-meta">
                <strong>{row.topic}</strong> · {formatDate(row.lesson_date)}
              </p>
              <p style={{ whiteSpace: 'pre-wrap' }}>{row.content}</p>
              <p className="muted" style={{ fontSize: '0.78rem' }}>
                Wystawiono: {formatDate(row.created_at)}
              </p>
            </article>
          ))}
        </div>
      ))}

      {/* W9: AI summary over all the caller's anonymous feedback (backend
          400s when there is nothing to summarize). */}
      {feedback.length > 0 && (
        <AiSummaryPanel subject="wszystkie przedmioty" summarize={summarizeFeedback} />
      )}
    </section>
  )
}