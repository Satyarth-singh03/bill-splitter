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
    <div className="stack" style={{ marginTop: 28 }}>
      <section className="card" aria-labelledby="invitations-heading">
        <h2 id="invitations-heading">Pending Invitations ({pendingInvites.length})</h2>

        {error ? (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        ) : null}

        {pendingInvites.length === 0 ? (
          <p className="muted">You have no pending home invitations right now.</p>
        ) : (
          <div className="stack">
            {pendingInvites.map((invite) => (
              <div key={invite.id} className="invite-card">
                <div>
                  <strong style={{ fontSize: '1.02rem' }}>{invite.homeName}</strong>
                  <p className="muted">Invited by {invite.inviterName}</p>
                  {invite.message ? (
                    <p style={{ margin: '6px 0 0', fontSize: '0.92rem' }}>
                      &ldquo;{invite.message}&rdquo;
                    </p>
                  ) : null}
                </div>
                <div className="share-actions">
                  <button
                    type="button"
                    disabled={busyId === invite.id}
                    onClick={() => void handleAction(invite.id, 'accept')}
                  >
                    {busyId === invite.id ? 'Working...' : 'Accept invitation'}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busyId === invite.id}
                    onClick={() => void handleAction(invite.id, 'reject')}
                  >
                    Reject invitation
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {unreadNotifications.length > 0 ? (
        <section className="card" aria-labelledby="notifications-heading">
          <h2 id="notifications-heading">Recent Notifications ({unreadNotifications.length})</h2>
          <ul className="member-list">
            {unreadNotifications.map((notif) => (
              <li key={notif.id} className="member-item">
                <span>{notif.message}</span>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => void onMarkRead(notif.id)}
                >
                  Mark read
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
