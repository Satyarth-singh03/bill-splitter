import { type FormEvent, useState } from 'react'
import type { Bill, Member } from '../types'
import { formatCents, formatPaidTimestamp } from '../utils/format'

type BillsPanelProps = {
  bills: Bill[]
  members: Member[]
  currentUserId: string
  isAdmin: boolean
  loading: boolean
  payingShareIds: ReadonlySet<string>
  paymentError: string | null
  onDismissPaymentError: () => void
  onPayShare: (billId: string, shareId: string) => Promise<void>
  onUpdateBill: (
    billId: string,
    input: { title: string; description?: string; category?: string; expenseDate?: string },
  ) => Promise<void>
}

export function BillsPanel({
  bills,
  members,
  currentUserId,
  isAdmin,
  loading,
  payingShareIds,
  paymentError,
  onDismissPaymentError,
  onPayShare,
  onUpdateBill,
}: BillsPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [editingBillId, setEditingBillId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editCategory, setEditCategory] = useState('General')
  const [editDate, setEditDate] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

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

  function startEditing(bill: Bill) {
    setEditingBillId(bill.id)
    setEditTitle(bill.title)
    setEditDescription(bill.description ?? '')
    setEditCategory(bill.category ?? 'General')
    setEditDate(bill.expenseDate ?? new Date().toISOString().slice(0, 10))
    setEditError(null)
  }

  async function handleSaveEdit(event: FormEvent, billId: string) {
    event.preventDefault()
    if (!editTitle.trim()) {
      setEditError('Title cannot be empty.')
      return
    }
    setSavingEdit(true)
    setEditError(null)
    try {
      await onUpdateBill(billId, {
        title: editTitle.trim(),
        description: editDescription.trim() || undefined,
        category: editCategory.trim() || 'General',
        expenseDate: editDate,
      })
      setEditingBillId(null)
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update expense.')
    } finally {
      setSavingEdit(false)
    }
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
            const canEdit = bill.createdByUserId === currentUserId || isAdmin
            const isEditing = editingBillId === bill.id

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

                {bill.description && !isEditing ? (
                  <p className="muted" style={{ marginBottom: 8 }}>
                    {bill.description}
                  </p>
                ) : null}

                {isEditing ? (
                  <form
                    onSubmit={(event) => void handleSaveEdit(event, bill.id)}
                    style={{ marginBottom: 10 }}
                  >
                    {editError ? (
                      <div className="alert alert-error" role="alert">
                        {editError}
                      </div>
                    ) : null}
                    <div className="field">
                      <label htmlFor={`edit-title-${bill.id}`}>Title</label>
                      <input
                        id={`edit-title-${bill.id}`}
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        disabled={savingEdit}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`edit-desc-${bill.id}`}>Description</label>
                      <input
                        id={`edit-desc-${bill.id}`}
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        disabled={savingEdit}
                      />
                    </div>
                    <div className="inline-form" style={{ marginBottom: 10 }}>
                      <div className="field">
                        <label htmlFor={`edit-cat-${bill.id}`}>Category</label>
                        <input
                          id={`edit-cat-${bill.id}`}
                          type="text"
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          disabled={savingEdit}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`edit-date-${bill.id}`}>Date</label>
                        <input
                          id={`edit-date-${bill.id}`}
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          disabled={savingEdit}
                        />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="submit" disabled={savingEdit}>
                        {savingEdit ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={savingEdit}
                        onClick={() => setEditingBillId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}

                <div style={{ display: 'flex', gap: 8, marginBottom: isExpanded ? 10 : 0 }}>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => toggleExpanded(bill.id)}
                  >
                    {isExpanded ? 'Hide details' : 'View shares & details'}
                  </button>
                  {canEdit && !isEditing ? (
                    <button type="button" className="secondary" onClick={() => startEditing(bill)}>
                      Edit
                    </button>
                  ) : null}
                </div>

                {isExpanded ? (
                  <ul className="share-list">
                    {bill.shares.map((share) => {
                      const memberName =
                        share.memberName ?? memberNameById.get(share.memberId) ?? 'Unknown member'
                      const isPaid = share.paidAt !== null
                      const isPaying = payingShareIds.has(share.id)
                      const creatorStillInHome =
                        bill.createdByUserId !== null &&
                        members.some((m) => m.userId === bill.createdByUserId)
                      const canVerify =
                        bill.createdByUserId === currentUserId || (!creatorStillInHome && isAdmin)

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
                                {share.verifiedByName
                                  ? ` · Verified by ${share.verifiedByName}`
                                  : ''}
                              </span>
                            ) : canVerify ? (
                              <>
                                <span className="badge badge-unpaid">Unpaid</span>
                                <button
                                  type="button"
                                  disabled={isPaying}
                                  onClick={() => void onPayShare(bill.id, share.id)}
                                >
                                  {isPaying ? 'Verifying...' : 'Verify paid'}
                                </button>
                              </>
                            ) : (
                              <span className="badge badge-unpaid">
                                Awaiting {bill.createdByName ?? 'creator'}&apos;s verification
                              </span>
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
