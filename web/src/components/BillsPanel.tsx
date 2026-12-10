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
  const memberNameById = new Map(members.map((member) => [member.id, member.name]))

  return (
    <section className="card" aria-labelledby="bills-heading">
      <h2 id="bills-heading">Bills ({bills.length})</h2>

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
        <p className="muted">Loading bills...</p>
      ) : bills.length === 0 ? (
        <p className="muted">
          No bills yet. Use the form on the left to add and split your first bill.
        </p>
      ) : (
        <div className="stack">
          {bills.map((bill) => {
            const paidCount = bill.shares.filter((share) => share.paidAt !== null).length
            return (
              <article key={bill.id} className="bill-card">
                <div className="bill-header">
                  <div>
                    <h3 className="bill-title">{bill.title}</h3>
                    <span className="muted">
                      {paidCount} of {bill.shares.length} shares paid
                    </span>
                  </div>
                  <span className="bill-total">{formatCents(bill.totalCents)}</span>
                </div>

                <ul className="share-list">
                  {bill.shares.map((share) => {
                    const memberName = memberNameById.get(share.memberId) ?? 'Unknown member'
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
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
