// Home page (route "/"): a greeting with the user's groups (student) or
// taught assignments (teacher) — the entry point to the learning views.
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { type UserPublic } from '../api/auth'

import { ErrorMessage, QueryStatus } from '../components/common/QueryStatus'
import { fetchMyGroups, fetchTaughtGroups } from '../api/groups'

interface Props {
  user: UserPublic
}

export default function DashboardPage({ user }: Props) {
  const mine = useQuery({ queryKey: ['groups', 'me'], queryFn: fetchMyGroups, enabled: user.role === 'student' })
  const taught = useQuery({ queryKey: ['groups', 'teaching'], queryFn: fetchTaughtGroups, enabled: user.role === 'teacher' })
  const q = user.role === 'student' ? mine : taught

  return (
    <section>
      <h1>Witaj, {user.first_name}!</h1>
      {user.role === 'admin' ? (
        <ul>
          <li><Link to="/admin/users">Użytkownicy</Link></li>
          <li><Link to="/admin/structure">Struktura uczelni</Link></li>
          <li><Link to="/admin/statistics">Statystyki</Link></li>
          <li><Link to="/admin/schedule">Edytor planu</Link></li>
        </ul>
      ) : (
        <>
          <QueryStatus isLoading={q.isLoading} /><ErrorMessage error={q.error} />
          <div className="card">
            <h2>{user.role === 'student' ? 'Twoje grupy' : 'Twoje przypisania'}</h2>
            <ul>{user.role === 'student'
              ? mine.data?.map(g => <li key={g.id}>{g.name} ({g.field_name})</li>)
              : taught.data?.map(t => <li key={t.assignment_id}>{t.subject_name}: {t.group_name}</li>)}</ul>
            <Link to="/grades">Oceny</Link> · <Link to="/schedule">Plan zajęć</Link> · <Link to="/feedback">Opinie</Link>
          </div>
        </>
      )}
    </section>
  )
}