import { createRootRoute, Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { ThemeToggle } from '../components/ThemeToggle'
import { AuthProvider, useAuth } from '../context/AuthContext'
import { ThemeProvider } from '../context/ThemeContext'

function AppLayout() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  const isAuthPage = pathname === '/login' || pathname === '/register' || (!loading && !user)

  async function handleLogout() {
    await logout()
    await navigate({ to: '/login' })
  }

  if (isAuthPage) {
    return <Outlet />
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-row">
          <Link to="/" className="brand-link" aria-label="Bill Splitter Dashboard">
            <img src="/logo.svg" alt="Bill Splitter logo" className="brand-logo" />
          </Link>
          <div>
            <Link to="/" className="brand-link">
              <h1>Bill Splitter</h1>
            </Link>
            <p className="app-subtitle">Shared household expenses, made simple.</p>
          </div>
        </div>

        <nav className="header-nav" aria-label="User navigation">
          {user ? (
            <>
              <span className="muted">
                Signed in as <strong>{user.name}</strong>
              </span>
              <button type="button" className="secondary" onClick={() => void handleLogout()}>
                Log out
              </button>
            </>
          ) : null}
          <ThemeToggle />
        </nav>
      </header>
      <Outlet />
    </div>
  )
}

export const Route = createRootRoute({
  component: () => (
    <ThemeProvider>
      <AuthProvider>
        <AppLayout />
      </AuthProvider>
    </ThemeProvider>
  ),
})
