import type { MemberNetBalance, SettlementSuggestion } from '../types'
import { formatCents } from '../utils/format'

type BalancesPanelProps = {
  netBalances: MemberNetBalance[]
  settlements: SettlementSuggestion[]
  loading: boolean
}

export function BalancesPanel({ netBalances, settlements, loading }: BalancesPanelProps) {
  return (
    <section className="card" aria-labelledby="balances-heading">
      <h2 id="balances-heading">Net Balances &amp; Settlements</h2>

      {loading ? (
        <p className="muted">Calculating balances...</p>
      ) : netBalances.length === 0 ? (
        <p className="muted">Add members to track net balances.</p>
      ) : (
        <>
          <ul className="balance-list">
            {netBalances.map((balance) => {
              const isPositive = balance.netCents > 0
              const isNegative = balance.netCents < 0
              return (
                <li key={balance.memberId} className="balance-row">
                  <div>
                    <strong>{balance.name}</strong>
                    <div className="muted" style={{ fontSize: '0.82rem' }}>
                      Paid {formatCents(balance.totalPaidCents)} · Share{' '}
                      {formatCents(balance.totalShareCents)}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    {isPositive ? (
                      <span className="badge badge-paid">
                        Gets back {formatCents(balance.netCents)}
                      </span>
                    ) : isNegative ? (
                      <span className="badge badge-unpaid">
                        Owes {formatCents(Math.abs(balance.netCents))}
                      </span>
                    ) : (
                      <span className="badge badge-paid">Settled</span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>

          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '0.95rem' }}>Suggested Settlements</h3>
            {settlements.length === 0 ? (
              <p className="muted">Everyone is settled up.</p>
            ) : (
              <>
                <ul className="member-list">
                  {settlements.map((s) => (
                    <li
                      key={`${s.fromMemberId}-${s.toMemberId}`}
                      className="member-item"
                      style={{ borderBottom: 'none', padding: '4px 0' }}
                    >
                      <span>
                        <strong>{s.fromName}</strong> pays <strong>{s.toName}</strong>
                      </span>
                      <strong>{formatCents(s.amountCents)}</strong>
                    </li>
                  ))}
                </ul>
                <p className="muted" style={{ fontSize: '0.8rem', marginTop: 6 }}>
                  Suggestions only — debts settle only when the expense creator verifies payment.
                </p>
              </>
            )}
          </div>
        </>
      )}
    </section>
  )
}
