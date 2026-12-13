import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import * as api from '../api/client'
import { AuthShell } from '../components/AuthShell'
import { InvitationsPanel } from '../components/InvitationsPanel'
import { useAuth } from '../context/AuthContext'
import type { AppNotification, DashboardSummary, HomeInvitation } from '../types'
import { formatCents } from '../utils/format'

export const Route = createFileRoute('/')({
  component: DashboardPage,
})

function DashboardPage() {
  const { user, loading: authLoading, login } = useAuth()
  const navigate = useNavigate()

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null)
  const [myInvitations, setMyInvitations] = useState<HomeInvitation[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [isSlow, setIsSlow] = useState(false)
  const [pageError, setPageError] = useState<string | null>(null)

  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newHomeName, setNewHomeName] = useState('')
  const [creatingHome, setCreatingHome] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  // Quick login state when unauthenticated at "/"
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginSubmitting, setLoginSubmitting] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setPageError(null)
    const slowTimer = window.setTimeout(() => setIsSlow(true), 1500)

    try {
      const [summary, invites, notifs] = await Promise.all([
        api.getDashboard(),
        api.listMyInvitations(),
        api.listNotifications(),
      ])
      setDashboard(summary)
      setMyInvitations(invites)
      setNotifications(notifs)
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to load dashboard.')
    } finally {
      window.clearTimeout(slowTimer)
      setIsSlow(false)
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!authLoading && user) {
      void loadDashboard()
    } else if (!authLoading && !user) {
      setDashboard(null)
      setMyInvitations([])
      setNotifications([])
    }
  }, [authLoading, user, loadDashboard])

  async function handleQuickLogin(event: FormEvent) {
    event.preventDefault()
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Please enter your email and password.')
      return
    }
    setLoginSubmitting(true)
    setLoginError(null)
    try {
      await login(loginEmail.trim(), loginPassword)
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to log in.')
    } finally {
      setLoginSubmitting(false)
    }
  }

  async function handleCreateHome(event: FormEvent) {
    event.preventDefault()
    const trimmed = newHomeName.trim()
    if (!trimmed) {
      setCreateError('Please enter a name for your home.')
      return
    }

    setCreatingHome(true)
    setCreateError(null)
    try {
      const created = await api.createHome(trimmed)
      setNewHomeName('')
      setShowCreateForm(false)
      await navigate({ to: '/homes/$homeId', params: { homeId: created.id } })
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create home.')
    } finally {
      setCreatingHome(false)
    }
  }

  async function handleRespondInvitation(invitationId: string, action: 'accept' | 'reject') {
    const updated = await api.respondToInvitation(invitationId, action)
    await loadDashboard()
    if (action === 'accept') {
      await navigate({ to: '/homes/$homeId', params: { homeId: updated.homeId } })
    }
  }

  async function handleMarkNotificationRead(notificationId: string) {
    await api.markNotificationRead(notificationId)
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, readAt: new Date().toISOString() } : n)),
    )
  }

  if (authLoading) {
    return (
      <main className="app-shell">
        <div className="card">
          <p className="muted">Loading Bill Splitter...</p>
        </div>
      </main>
    )
  }

  if (!user) {
    return (
      <AuthShell mode="login">
        {loginError ? (
          <div className="alert alert-error" role="alert">
            {loginError}
          </div>
        ) : null}

        <form onSubmit={handleQuickLogin}>
          <div className="field">
            <label htmlFor="landing-email">Email address</label>
            <input
              id="landing-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={loginEmail}
              onChange={(event) => setLoginEmail(event.target.value)}
              disabled={loginSubmitting}
            />
          </div>

          <div className="field">
            <label htmlFor="landing-password">Password</label>
            <input
              id="landing-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={loginPassword}
              onChange={(event) => setLoginPassword(event.target.value)}
              disabled={loginSubmitting}
            />
          </div>

          <button type="submit" style={{ width: '100%', marginTop: 8 }} disabled={loginSubmitting}>
            {loginSubmitting ? 'Logging in...' : 'Log in to Bill Splitter'}
          </button>
        </form>
      </AuthShell>
    )
  }

  const allHomes = dashboard ? [...dashboard.createdHomes, ...dashboard.memberHomes] : []

  return (
    <main>
      {pageError ? (
        <div className="alert alert-error" role="alert">
          <span>{pageError}</span>
          <button
            type="button"
            className="secondary"
            style={{ marginLeft: 10 }}
            onClick={() => void loadDashboard()}
          >
            Retry
          </button>
        </div>
      ) : null}

      {isSlow ? (
        <div className="alert alert-info" role="status">
          The server is taking longer than usual to respond...
        </div>
      ) : null}

      <section className="dashboard-hero">
        <div>
          <h2 className="welcome-heading">Welcome back, {user.name}!</h2>
          <p className="muted">
            Select a shared home below or create a new one to manage expenses.
          </p>
        </div>

        <button type="button" onClick={() => setShowCreateForm((prev) => !prev)}>
          {showCreateForm ? 'Close' : '+ Create new home'}
        </button>
      </section>

      {dashboard ? (
        <section className="compact-stats" aria-label="Home summary">
          <div className="card compact-stat-card">
            <span className="muted">Homes created</span>
            <strong className="stat-value">{dashboard.createdHomes.length}</strong>
          </div>
          <div className="card compact-stat-card">
            <span className="muted">Homes joined</span>
            <strong className="stat-value">{dashboard.memberHomes.length}</strong>
          </div>
          <div className="card compact-stat-card">
            <span className="muted">Overall net balance</span>
            <strong className="stat-value">{formatCents(dashboard.netBalancePaise)}</strong>
          </div>
        </section>
      ) : null}

      {showCreateForm ? (
        <section
          className="card"
          style={{ marginBottom: 24 }}
          aria-labelledby="create-home-heading"
        >
          <h2 id="create-home-heading">Create a new home</h2>
          {createError ? (
            <div className="alert alert-error" role="alert">
              {createError}
            </div>
          ) : null}
          <form onSubmit={handleCreateHome} className="inline-form">
            <div className="field">
              <label htmlFor="create-home-name">Home name</label>
              <input
                id="create-home-name"
                type="text"
                placeholder="e.g. Flat 302 or Hostel Room 12"
                value={newHomeName}
                onChange={(event) => setNewHomeName(event.target.value)}
                disabled={creatingHome}
              />
            </div>
            <button type="submit" disabled={creatingHome}>
              {creatingHome ? 'Creating...' : 'Create home'}
            </button>
          </form>
        </section>
      ) : null}

      <section aria-labelledby="your-homes-heading">
        <h2 id="your-homes-heading" style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
          Your Homes ({allHomes.length})
        </h2>

        {loading && !dashboard ? (
          <div className="card">
            <p className="muted">Loading your homes...</p>
          </div>
        ) : allHomes.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
            <h3 style={{ margin: '0 0 8px' }}>No homes yet</h3>
            <p className="muted" style={{ marginBottom: 16 }}>
              Create your first shared home or accept an invitation below to get started.
            </p>
            <button type="button" onClick={() => setShowCreateForm(true)}>
              Create your first home
            </button>
          </div>
        ) : (
          <div className="homes-grid">
            {allHomes.map((home) => {
              const memberCount = home.memberCount ?? 1
              return (
                <article key={home.id} className="card home-card">
                  <div className="home-card-top">
                    <div>
                      <h3 className="home-card-title">{home.name}</h3>
                      <p className="muted">
                        {memberCount} {memberCount === 1 ? 'member' : 'members'}
                      </p>
                    </div>
                    <span
                      className={`badge ${home.role === 'admin' ? 'badge-paid' : 'badge-unpaid'}`}
                    >
                      {home.role === 'admin' ? 'Admin' : 'Member'}
                    </span>
                  </div>

                  <Link
                    to="/homes/$homeId"
                    params={{ homeId: home.id }}
                    className="nav-link nav-link-primary home-card-action"
                  >
                    Open home &rarr;
                  </Link>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <InvitationsPanel
        invitations={myInvitations}
        notifications={notifications}
        onRespond={handleRespondInvitation}
        onMarkRead={handleMarkNotificationRead}
      />
    </main>
  )
}
