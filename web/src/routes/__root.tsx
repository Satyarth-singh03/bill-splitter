import { createRootRoute, Outlet } from '@tanstack/react-router'

export const Route = createRootRoute({
  component: () => (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Shared Bill Splitter</h1>
          <p className="app-subtitle">Split household bills in exact cents and track payments.</p>
        </div>
      </header>
      <Outlet />
    </div>
  ),
})
