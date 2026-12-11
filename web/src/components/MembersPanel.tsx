import { type FormEvent, useState } from 'react'
import type { HomeInvitation, Member } from '../types'

type MembersPanelProps = {
  members: Member[]
  isAdmin: boolean
  invitations: HomeInvitation[]
  onInviteMember: (email: string) => Promise<void>
  onCancelInvitation: (invitationId: string) => Promise<void>
}

export function MembersPanel({
  members,
  isAdmin,
  invitations,
  onInviteMember,
  onCancelInvitation,
}: MembersPanelProps) {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const pendingInvitations = invitations.filter((inv) => inv.status === 'pending')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = email.trim()
    if (!trimmed) {
      setError('Please enter a registered user email.')
      return
    }

    setSubmitting(true)
    setError(null)
    setSuccess(null)
    try {
      await onInviteMember(trimmed)
      setEmail('')
      setSuccess(`Invitation sent to ${trimmed}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send invitation.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card" aria-labelledby="members-heading">
      <h2 id="members-heading">Members ({members.length})</h2>

      {members.length === 0 ? (
        <p className="muted" style={{ marginBottom: 12 }}>
          Invite registered users to collaborate in this home.
        </p>
      ) : (
        <ol className="member-list" style={{ marginBottom: 12 }}>
          {members.map((member, index) => (
            <li key={member.id} className="member-item">
              <span>
                {index + 1}. {member.name}
                {member.email ? <span className="muted"> ({member.email})</span> : null}
              </span>
              {member.role === 'admin' ? (
                <span className="badge badge-paid">Admin</span>
              ) : (
                <span className="badge badge-unpaid">Member</span>
              )}
            </li>
          ))}
        </ol>
      )}

      {isAdmin ? (
        <>
          {error ? (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          ) : null}
          {success ? (
            <div className="alert alert-info" role="status">
              {success}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="inline-form">
            <div className="field">
              <label htmlFor="invite-member-email">Invite by email</label>
              <input
                id="invite-member-email"
                type="email"
                placeholder="roommate@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={submitting}
              />
            </div>
            <button type="submit" disabled={submitting}>
              {submitting ? 'Sending...' : 'Invite'}
            </button>
          </form>

          {pendingInvitations.length > 0 ? (
            <div style={{ marginTop: 12 }}>
              <p className="muted" style={{ fontWeight: 600, marginBottom: 6 }}>
                Pending invitations
              </p>
              <ul className="member-list">
                {pendingInvitations.map((inv) => (
                  <li key={inv.id} className="member-item">
                    <span>
                      {inv.inviteeName} ({inv.inviteeEmail})
                    </span>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => void onCancelInvitation(inv.id)}
                    >
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : (
        <p className="muted">Only the home administrator can invite new members.</p>
      )}
    </section>
  )
}
