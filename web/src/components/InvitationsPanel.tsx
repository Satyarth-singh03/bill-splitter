import { useState } from 'react'
import type { AppNotification, HomeInvitation } from '../types'

type InvitationsPanelProps = {
  invitations: HomeInvitation[]
  notifications: AppNotification[]
  onRespond: (invitationId: string, action: 'accept' | 'reject') => Promise<void>
  onMarkRead: (notificationId: string) => Promise<void>
}

export function InvitationsPanel({
  invitations,
  notifications,
  onRespond,
  onMarkRead,
}: InvitationsPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const pendingInvites = invitations.filter((inv) => inv.status === 'pending')
  const unreadNotifications = notifications.filter((n) => n.readAt === null)

  if (pendingInvites.length === 0 && unreadNotifications.length === 0) {
    return null
  }

  async function handleAction(invitationId: string, action: 'accept' | 'reject') {
    setBusyId(invitationId)
    setError(null)
    try {
      await onRespond(invitationId, action)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to respond to invitation.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="card" style={{ marginBottom: 20 }} aria-labelledby="inbox-heading">
      <h2 id="inbox-heading">Invitations &amp; Notifications</h2>

      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}

      {pendingInvites.length > 0 ? (
        <div className="stack" style={{ marginBottom: unreadNotifications.length > 0 ? 14 : 0 }}>
          {pendingInvites.map((invite) => (
            <div key={invite.id} className="share-row" style={{ borderTop: 'none', paddingTop: 0 }}>
              <div>
                <strong>{invite.homeName}</strong>
                <p className="muted">Invited by {invite.inviterName}</p>
              </div>
              <div className="share-actions">
                <button
                  type="button"
                  disabled={busyId === invite.id}
                  onClick={() => void handleAction(invite.id, 'accept')}
                >
                  {busyId === invite.id ? 'Working...' : 'Accept'}
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busyId === invite.id}
                  onClick={() => void handleAction(invite.id, 'reject')}
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {unreadNotifications.length > 0 ? (
        <ul className="member-list">
          {unreadNotifications.map((notif) => (
            <li key={notif.id} className="member-item">
              <span>{notif.message}</span>
              <button type="button" className="secondary" onClick={() => void onMarkRead(notif.id)}>
                Mark read
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
