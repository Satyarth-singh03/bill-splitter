import type { ActivityLog } from '../types'
import { formatPaidTimestamp } from '../utils/format'

type ActivityLogPanelProps = {
  activity: ActivityLog[]
  loading: boolean
}

export function ActivityLogPanel({ activity, loading }: ActivityLogPanelProps) {
  return (
    <section className="card" aria-labelledby="history-heading">
      <h2 id="history-heading">History</h2>

      {loading ? (
        <p className="muted">Loading history...</p>
      ) : activity.length === 0 ? (
        <p className="muted">No activity recorded for this home yet.</p>
      ) : (
        <ul className="member-list">
          {activity.map((entry) => (
            <li
              key={entry.id}
              className="member-item"
              style={{ alignItems: 'flex-start', gap: 12 }}
            >
              <span>{entry.summary}</span>
              <span className="muted" style={{ whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                {formatPaidTimestamp(entry.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
