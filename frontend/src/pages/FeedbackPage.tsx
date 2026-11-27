// Feedback screen (route "/feedback") — dispatches by role: students rate
// their lesson topics anonymously (README S5), teachers read the opinions
// about their own lessons (README W7). Admins have no feedback views, so
// they get an explicit note instead — same pattern as GradesPage/GroupsPage.
import type { Role } from '../api/auth'

import StudentFeedbackPage from './student/StudentFeedbackPage'
import TeacherFeedbackPage from './teacher/TeacherFeedbackPage'

interface Props {
  role: Role
}

export default function FeedbackPage({ role }: Props) {
  if (role === 'student') {
    return <StudentFeedbackPage />
  }
  if (role === 'teacher') {
    return <TeacherFeedbackPage />
  }
  return (
    <section>
      <h1>Opinie</h1>
      <p className="muted">Opinie o zajęciach nie dotyczą konta administratora.</p>
    </section>
  )
}