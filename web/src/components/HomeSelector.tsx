import { type FormEvent, useState } from 'react'
import type { Home } from '../types'

type HomeSelectorProps = {
  homes: Home[]
  selectedHomeId: string | null
  onSelectHome: (homeId: string) => void
  onCreateHome: (name: string) => Promise<void>
}

export function HomeSelector({
  homes,
  selectedHomeId,
  onSelectHome,
  onCreateHome,
}: HomeSelectorProps) {
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Please enter a home name.')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await onCreateHome(trimmed)
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create home.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card" aria-labelledby="homes-heading">
      <h2 id="homes-heading">Home</h2>

      {homes.length > 0 ? (
        <div className="field">
          <label htmlFor="home-select">Active home</label>
          <select
            id="home-select"
            value={selectedHomeId ?? ''}
            onChange={(event) => onSelectHome(event.target.value)}
          >
            {homes.map((home) => (
              <option key={home.id} value={home.id}>
                {home.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="muted" style={{ marginBottom: 12 }}>
          No homes yet. Create your first shared home below.
        </p>
      )}

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="inline-form">
        <div className="field">
          <label htmlFor="new-home-name">New home name</label>
          <input
            id="new-home-name"
            type="text"
            placeholder="e.g. Flat 302"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={submitting}
          />
        </div>
        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating...' : 'Create'}
        </button>
      </form>
    </section>
  )
}
