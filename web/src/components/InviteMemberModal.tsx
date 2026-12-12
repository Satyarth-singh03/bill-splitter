import { type FormEvent, useState } from 'react'
import type { HomeInvitation } from '../types'

type InviteMemberModalProps = {
  homeName: string
  invitations: HomeInvitation[]
  onInvite: (email: string, message?: string) => Promise<void>
  onCancelInvitation: (invitationId: string) => Promise<void>
  onClose: () => void
}

export function InviteMemberModal({
  homeName,
  invitations,
  onInvite,
  onCancelInvitation,
  onClose,
}: InviteMemberModalProps) {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const pendingInvitations = invitations.filter((inv) => inv.status === 'pending')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Please enter the email address of a registered user.')
      return
    }

    setSubmitting(true)
    setError(null)
    setSuccess(null)
    try {
      await onInvite(trimmedEmail, message.trim() || undefined)
      setEmail('')
      setMessage('')
      setSuccess(`Invitation sent to ${trimmedEmail}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send invitation.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
    >
      <div className="card modal-card">
        <div className="bill-header" style={{ marginBottom: 12 }}>
          <div>
            <h2 id="invite-modal-title" style={{ margin: 0 }}>
              Add Members to {homeName}
            </h2>
            <p className="muted">Invite an existing registered user by their email address.</p>
          </div>
          <button type="button" className="secondary" onClick={onClose}>
            Back
          </button>
        </div>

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

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="invite-email">Email address</label>
            <input
              id="invite-email"
              type="email"
              placeholder="Enter registered user email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="field">
            <label htmlFor="invite-message">Invitation message (optional)</label>
            <input
              id="invite-message"
              type="text"
              placeholder="Add a short note for your roommate"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              disabled={submitting}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
            <button type="button" className="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send Invitation'}
            </button>
          </div>
        </form>

        {pendingInvitations.length > 0 ? (
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <p className="muted" style={{ fontWeight: 600, marginBottom: 8 }}>
              Pending invitations ({pendingInvitations.length})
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
      </div>
    </div>
  )
}
