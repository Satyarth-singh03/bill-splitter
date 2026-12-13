import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { ThemeToggle } from './ThemeToggle'

type AuthShellProps = {
  mode: 'login' | 'register'
  children: ReactNode
}

export function AuthShell({ mode, children }: AuthShellProps) {
  return (
    <div className="auth-page">
      <div className="auth-topbar">
        <div className="brand-row">
          <img src="/logo.svg" alt="Bill Splitter logo" className="brand-logo" />
          <span className="auth-brand-name">Bill Splitter</span>
        </div>
        <ThemeToggle />
      </div>

      <div className="auth-content">
        <div className="auth-card-wrapper">
          <div className="auth-intro">
            <h1>Welcome to Bill Splitter</h1>
            <p>Share household expenses, keep track of bills, and stay organized together.</p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <Link
              to="/login"
              className={`auth-tab ${mode === 'login' ? 'auth-tab-active' : ''}`}
              role="tab"
              aria-selected={mode === 'login'}
            >
              Log in
            </Link>
            <Link
              to="/register"
              className={`auth-tab ${mode === 'register' ? 'auth-tab-active' : ''}`}
              role="tab"
              aria-selected={mode === 'register'}
            >
              Create account
            </Link>
          </div>

          {children}
        </div>
      </div>
    </div>
  )
}
