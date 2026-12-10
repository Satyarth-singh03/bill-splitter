import type { Balance } from '../types'
import { formatCents } from '../utils/format'

type BalancesPanelProps = {
  balances: Balance[]
  loading: boolean
}

export function BalancesPanel({ balances, loading }: BalancesPanelProps) {
  return (
    <section className="card" aria-labelledby="balances-heading">
      <h2 id="balances-heading">Outstanding Balances</h2>

      {loading ? (
        <p className="muted">Loading balances...</p>
      ) : balances.length === 0 ? (
        <p className="muted">Add members to track outstanding balances.</p>
      ) : (
        <ul className="balance-list">
          {balances.map((balance) => (
            <li key={balance.memberId} className="balance-row">
              <span>{balance.name}</span>
              <strong>{formatCents(balance.outstandingCents)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
