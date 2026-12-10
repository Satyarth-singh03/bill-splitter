import { type FormEvent, useState } from 'react'
import type { Member } from '../types'

type MembersPanelProps = {
  members: Member[]
  onAddMember: (name: string) => Promise<void>
}

export function MembersPanel({ members, onAddMember }: MembersPanelProps) {
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Please enter a member name.')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await onAddMember(trimmed)
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add member.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card" aria-labelledby="members-heading">
      <h2 id="members-heading">Members ({members.length})</h2>

      {members.length === 0 ? (
        <p className="muted" style={{ marginBottom: 12 }}>
          Add members in the order they should receive any remainder cents.
        </p>
      ) : (
        <ol className="member-list" style={{ marginBottom: 12 }}>
          {members.map((member, index) => (
            <li key={member.id} className="member-item">
              <span>
                {index + 1}. {member.name}
              </span>
            </li>
          ))}
        </ol>
      )}

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="inline-form">
        <div className="field">
          <label htmlFor="new-member-name">Add member</label>
          <input
            id="new-member-name"
            type="text"
            placeholder="e.g. Asha"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={submitting}
          />
        </div>
        <button type="submit" disabled={submitting}>
          {submitting ? 'Adding...' : 'Add'}
        </button>
      </form>
    </section>
  )
}
