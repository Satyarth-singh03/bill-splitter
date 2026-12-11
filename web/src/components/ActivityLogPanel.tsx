import type { ActivityLog } from '../types'
import { formatPaidTimestamp } from '../utils/format'

type ActivityLogPanelProps = {
  activity: ActivityLog[]
  loading: boolean
}

export function ActivityLogPanel({ activity, loading }: ActivityLogPanelProps) {
  return (
    <section className="card" aria-labelledby="activity-heading">
      <h2 id="activity-heading">Activity Log</h2>

      {loading ? (
        <p className="muted">Loading activity...</p>
      ) : activity.length === 0 ? (
        <p className="muted">No household activity recorded yet.</p>
      ) : (
        <ul className="member-list">
          {activity.map((entry) => (
            <li
              key={entry.id}
              className="member-item"
              style={{ alignItems: 'flex-start', gap: 12 }}
            >
              <span>{entry.summary}</span>
              <span className="muted" style={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                {formatPaidTimestamp(entry.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
