// Root component: auth gate + the routed app shell.
//
//   booting ──token?──▶ GET /auth/me (useQuery) ──ok──▶ logged in (Layout + routes)
//     │ no                      └─401──▶ clear token ─▶ login form
//     │                          └─other─▶ login form, token KEPT — the backend
//     └──────────────────────────▶ login form  may just be briefly down
//
// The logged-in user is CACHED SERVER STATE (TanStack Query, key
// ['me']): the boot fetch is the query's initial load, login writes
// the fresh user into that cache, logout clears the whole cache and
// forces a full page load back to "/".
//
// After login the URL decides what renders inside the shared Layout.
// <Routes> is only reachable when `user` is set, so every route below
// is implicitly protected — you cannot deep-link into the app logged
// out. Role-specific subtrees (the /admin/* pages) additionally go
// through <RequireRole>, which renders an explicit 403 note for wrong
// roles instead of letting the page fire raw 403s from the API.

import { useEffect } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'

import { clearToken, fetchCurrentUser, hasToken, type Role, type UserPublic } from './api/auth'

import RequireRole from './components/common/RequireRole'
import Layout from './components/layout/Layout'
import DashboardPage from './pages/DashboardPage'
import FeedbackPage from './pages/FeedbackPage'
import GradesPage from './pages/GradesPage'
import GroupsPage from './pages/GroupsPage'
import LoginPage from './pages/LoginPage'
import MessagesPage from './pages/MessagesPage'
import PlaceholderPage from './pages/PlaceholderPage'
import SchedulePage from './pages/SchedulePage'
import AdminSchedulePage from './pages/admin/AdminSchedulePage'
import AdminStatisticsPage from './pages/admin/AdminStatisticsPage'
import AdminStructurePage from './pages/admin/AdminStructurePage'
import AdminUsersPage from './pages/admin/AdminUsersPage'

/** Cache key of the logged-in user's data (GET /auth/me). */
const ME_KEY = ['me'] as const


// Where each role lands right after login — its main working screen,
const HOME_BY_ROLE: Record<Role, string> = {
  student: '/grades',
  teacher: '/grades',
  admin: '/admin/users',
}

export default function App() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  // The boot-time /auth/me fetch as a query: one cached round-trip the
  // app can read anywhere via the same key.
  const meQuery = useQuery({
    queryKey: ME_KEY,
    queryFn: fetchCurrentUser,
    retry: false,
    enabled: hasToken(),
  })

  const user = meQuery.data ?? null

  useEffect(() => {
    // Only a 401 means the token itself is dead/expired — drop it. Any
    // other failure (backend briefly down, network glitch) leaves the
    // token alone: the session is still valid, and the next boot or
    // retry recovers it instead of silently logging the user out.
    if (
      meQuery.isError &&
      isAxiosError(meQuery.error) &&
      meQuery.error.response?.status === 401
    ) {
      clearToken()
    }
  }, [meQuery.isError, meQuery.error])

  // "Booting" = a token exists AND its /auth/me fetch is still in
  // flight. A disabled (logged-out) query is also status "pending",
  // but its fetchStatus is "idle" — that case means: show the login.
  const booting = meQuery.isPending && meQuery.fetchStatus !== 'idle'

  if (booting) {
    return <p className="muted" style={{ padding: '2rem' }}>Wczytywanie…</p>
  }

  if (!user) {
    return <LoginPage onLoggedIn={handleLoggedIn} />
  }

  // Login succeeded: LoginPage already stored the token and fetched the
  // fresh user — park it in the ['me'] cache so the query above (and
  // any other ['me'] reader) sees it without another round-trip, then
  // land on the role's working screen
  function handleLoggedIn(loggedIn: UserPublic) {
    queryClient.setQueryData(ME_KEY, loggedIn)
    navigate(HOME_BY_ROLE[loggedIn.role], { replace: true })
  }

  // Logout: drop the token and EVERY cached query in one go — one
  // user's data must never leak into the next login's session.
  function handleLogout() {
    clearToken()
    queryClient.clear()
    window.location.assign('/')
  }

  return (
    <Routes>
      {/* Pathless "layout route": wraps every child below in the shared
          Header + Navbar + Footer shell (see components/layout/Layout.tsx). */}
      <Route element={<Layout user={user} onLogout={handleLogout} />}>
        {/* index = the "/" route (no path of its own) */}
        <Route index element={<DashboardPage user={user} />} />

        <Route path="grades" element={<GradesPage role={user.role} />} />
        <Route path="groups" element={<GroupsPage role={user.role} />} />
        <Route path="schedule" element={<SchedulePage role={user.role} />} />
        <Route path="messages" element={<MessagesPage user={user} />} />
        <Route path="materials" element={<PlaceholderPage title="Materiały" />} />
        <Route path="feedback" element={<FeedbackPage role={user.role} />} />

        <Route element={<RequireRole roles={['admin']} user={user} />}>
          <Route path="admin/users" element={<AdminUsersPage me={user} />} />
          <Route path="admin/structure" element={<AdminStructurePage />} />
          <Route path="admin/schedule" element={<AdminSchedulePage />} />
          <Route path="admin/statistics" element={<AdminStatisticsPage />} />
        </Route>

        {/* Nothing matched the URL -> 404 instead of a blank page. */}
        <Route path="*" element={<PlaceholderPage title="404 — nie znaleziono strony" />} />
      </Route>
    </Routes>
  )
}

