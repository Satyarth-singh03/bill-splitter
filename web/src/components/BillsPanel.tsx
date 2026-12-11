import { useState } from 'react'
import type { Bill, Member } from '../types'
import { formatCents, formatPaidTimestamp } from '../utils/format'

type BillsPanelProps = {
  bills: Bill[]
  members: Member[]
  loading: boolean
  payingShareIds: ReadonlySet<string>
  paymentError: string | null
  onDismissPaymentError: () => void
  onPayShare: (billId: string, shareId: string) => Promise<void>
}

export function BillsPanel({
  bills,
  members,
  loading,
  payingShareIds,
  paymentError,
  onDismissPaymentError,
  onPayShare,
}: BillsPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const memberNameById = new Map(members.map((member) => [member.id, member.name]))

  function toggleExpanded(billId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(billId)) {
        next.delete(billId)
      } else {
        next.add(billId)
      }
      return next
    })
  }

  return (
    <section className="card" aria-labelledby="bills-heading">
      <h2 id="bills-heading">Expense History ({bills.length})</h2>

      {paymentError ? (
        <div className="alert alert-error" role="alert">
          <span>{paymentError}</span>
          <button
            type="button"
            className="secondary"
            style={{ marginLeft: 10 }}
            onClick={onDismissPaymentError}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {loading ? (
        <p className="muted">Loading expenses...</p>
      ) : bills.length === 0 ? (
        <p className="muted">
          No expenses yet. Use the form on the left to add and split your first household expense.
        </p>
      ) : (
        <div className="stack">
          {bills.map((bill) => {
            const paidCount = bill.shares.filter((share) => share.paidAt !== null).length
            const isSettled = bill.shares.length > 0 && paidCount === bill.shares.length
            const isExpanded = expandedIds.has(bill.id)

            return (
              <article key={bill.id} className="bill-card">
                <div className="bill-header">
                  <div>
                    <h3 className="bill-title">{bill.title}</h3>
                    <p className="muted">
                      {bill.category ?? 'General'} · {bill.expenseDate ?? 'Today'} ·{' '}
                      {bill.splitMethod === 'custom' ? 'Custom split' : 'Equal split'}
                    </p>
                    <p className="muted">
                      Added by <strong>{bill.createdByName ?? 'Member'}</strong> · Paid by{' '}
                      <strong>{bill.paidByName ?? 'Member'}</strong>
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="bill-total">{formatCents(bill.totalCents)}</div>
                    <div style={{ marginTop: 4 }}>
                      <span className={`badge ${isSettled ? 'badge-paid' : 'badge-unpaid'}`}>
                        {isSettled ? 'Settled' : `${paidCount}/${bill.shares.length} paid`}
                      </span>
                    </div>
                  </div>
                </div>

                {bill.description ? (
                  <p className="muted" style={{ marginBottom: 8 }}>
                    {bill.description}
                  </p>
                ) : null}

                <div style={{ marginBottom: isExpanded ? 10 : 0 }}>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => toggleExpanded(bill.id)}
                  >
                    {isExpanded ? 'Hide details' : 'View shares & details'}
                  </button>
                </div>

                {isExpanded ? (
                  <ul className="share-list">
                    {bill.shares.map((share) => {
                      const memberName =
                        share.memberName ?? memberNameById.get(share.memberId) ?? 'Unknown member'
                      const isPaid = share.paidAt !== null
                      const isPaying = payingShareIds.has(share.id)

                      return (
                        <li key={share.id} className="share-row">
                          <div className="share-info">
                            <span>{memberName}</span>
                            <strong>{formatCents(share.amountCents)}</strong>
                          </div>

                          <div className="share-actions">
                            {isPaid ? (
                              <span className="badge badge-paid">
                                Paid {share.paidAt ? `· ${formatPaidTimestamp(share.paidAt)}` : ''}
                              </span>
                            ) : (
                              <>
                                <span className="badge badge-unpaid">Unpaid</span>
                                <button
                                  type="button"
                                  disabled={isPaying}
                                  onClick={() => void onPayShare(bill.id, share.id)}
                                >
                                  {isPaying ? 'Paying...' : 'Pay share'}
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
