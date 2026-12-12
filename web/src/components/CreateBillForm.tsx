import { type FormEvent, useEffect, useState } from 'react'
import type { Member } from '../types'
import { formatCents, parseDollarsToCents, parseNonNegativeToCents } from '../utils/format'

const CATEGORIES = [
  'General',
  'Groceries',
  'Electricity',
  'Internet',
  'Rent',
  'Cleaning',
  'Household supplies',
]

type CreateBillInput = {
  title: string
  totalCents: number
  description?: string
  category?: string
  expenseDate?: string
  paidByMemberId?: string
  participantMemberIds?: string[]
  splitMethod?: 'equal' | 'custom'
  customShares?: Array<{ memberId: string; amountCents: number }>
}

type CreateBillFormProps = {
  members: Member[]
  currentUserId: string
  onCreateBill: (input: CreateBillInput) => Promise<void>
}

export function CreateBillForm({ members, currentUserId, onCreateBill }: CreateBillFormProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [amountText, setAmountText] = useState('')
  const [category, setCategory] = useState('Groceries')
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [paidByMemberId, setPaidByMemberId] = useState('')
  const [splitMethod, setSplitMethod] = useState<'equal' | 'custom'>('equal')
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>([])
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setSelectedParticipantIds(members.map((m) => m.id))
    const myMember = members.find((m) => m.userId === currentUserId)
    setPaidByMemberId(myMember?.id ?? members[0]?.id ?? '')
    setCustomAmounts({})
  }, [members, currentUserId])

  const parsedCents = parseDollarsToCents(amountText)
  const hasMembers = members.length > 0

  function toggleParticipant(memberId: string) {
    setSelectedParticipantIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    )
  }

  const customSumCents = selectedParticipantIds.reduce((sum, id) => {
    const val = parseNonNegativeToCents(customAmounts[id] ?? '0')
    return val === null ? sum : sum + val
  }, 0)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!hasMembers) {
      setError('Add at least one member before creating an expense.')
      return
    }

    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Please enter an expense title.')
      return
    }

    if (parsedCents === null) {
      setError('Enter a valid positive amount (e.g. 1000 or 1000.50).')
      return
    }

    if (selectedParticipantIds.length === 0) {
      setError('Select at least one member to participate in the split.')
      return
    }

    let customShares: Array<{ memberId: string; amountCents: number }> | undefined
    if (splitMethod === 'custom') {
      const built: Array<{ memberId: string; amountCents: number }> = []
      for (const memberId of selectedParticipantIds) {
        const parsedShare = parseNonNegativeToCents(customAmounts[memberId] ?? '0')
        if (parsedShare === null) {
          setError('All custom share amounts must be valid non-negative numbers.')
          return
        }
        built.push({ memberId, amountCents: parsedShare })
      }
      const totalCustom = built.reduce((acc, s) => acc + s.amountCents, 0)
      if (totalCustom !== parsedCents) {
        setError(
          `Custom shares (${formatCents(totalCustom)}) must equal total (${formatCents(parsedCents)}).`,
        )
        return
      }
      customShares = built
    }

    setSubmitting(true)
    setError(null)
    try {
      await onCreateBill({
        title: trimmedTitle,
        totalCents: parsedCents,
        description: description.trim() || undefined,
        category,
        expenseDate,
        paidByMemberId: paidByMemberId || undefined,
        participantMemberIds: splitMethod === 'equal' ? selectedParticipantIds : undefined,
        splitMethod,
        customShares,
      })
      setTitle('')
      setDescription('')
      setAmountText('')
      setCustomAmounts({})
      setSplitMethod('equal')
      setSelectedParticipantIds(members.map((m) => m.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create expense.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card" aria-labelledby="create-bill-heading">
      <h2 id="create-bill-heading">Add Expense</h2>

      {!hasMembers ? (
        <p className="muted">Add at least one member to this home before adding an expense.</p>
      ) : (
        <form onSubmit={handleSubmit}>
          {error ? (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="bill-title">Title</label>
            <input
              id="bill-title"
              type="text"
              placeholder="e.g. Groceries"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="field">
            <label htmlFor="bill-description">Description (optional)</label>
            <input
              id="bill-description"
              type="text"
              placeholder="Optional note about this expense"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="inline-form" style={{ marginBottom: 10 }}>
            <div className="field">
              <label htmlFor="bill-category">Category</label>
              <select
                id="bill-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                disabled={submitting}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="bill-date">Date</label>
              <input
                id="bill-date"
                type="date"
                value={expenseDate}
                onChange={(event) => setExpenseDate(event.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="inline-form" style={{ marginBottom: 10 }}>
            <div className="field">
              <label htmlFor="bill-paid-by">Paid by</label>
              <select
                id="bill-paid-by"
                value={paidByMemberId}
                onChange={(event) => setPaidByMemberId(event.target.value)}
                disabled={submitting}
              >
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="bill-split-method">Split method</label>
              <select
                id="bill-split-method"
                value={splitMethod}
                onChange={(event) => setSplitMethod(event.target.value as 'equal' | 'custom')}
                disabled={submitting}
              >
                <option value="equal">Equal</option>
                <option value="custom">Custom amounts</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="bill-amount">Total amount (₹)</label>
            <input
              id="bill-amount"
              type="text"
              inputMode="decimal"
              placeholder="e.g. 1000.00"
              value={amountText}
              onChange={(event) => setAmountText(event.target.value)}
              disabled={submitting}
            />
            {splitMethod === 'equal' &&
            parsedCents !== null &&
            selectedParticipantIds.length > 0 ? (
              <span className="muted">
                Equal split: {formatCents(Math.floor(parsedCents / selectedParticipantIds.length))}{' '}
                per person across {selectedParticipantIds.length}{' '}
                {selectedParticipantIds.length === 1 ? 'member' : 'members'}
              </span>
            ) : null}
            {splitMethod === 'custom' && parsedCents !== null ? (
              <span className="muted">
                Allocated: {formatCents(customSumCents)} / {formatCents(parsedCents)}
              </span>
            ) : null}
          </div>

          <fieldset
            style={{
              border: '1px solid var(--border)',
              borderRadius: 6,
              padding: '8px 10px',
              margin: '0 0 12px',
            }}
          >
            <legend style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              Split among ({selectedParticipantIds.length}/{members.length})
            </legend>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {members.map((member) => {
                const isChecked = selectedParticipantIds.includes(member.id)
                return (
                  <div
                    key={member.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: '0.9rem',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        style={{ width: 'auto' }}
                        checked={isChecked}
                        onChange={() => toggleParticipant(member.id)}
                        disabled={submitting}
                      />
                      <span>{member.name}</span>
                    </label>

                    {splitMethod === 'custom' && isChecked ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Custom amount for ${member.name}`}
                        placeholder="0.00"
                        style={{ width: 110 }}
                        value={customAmounts[member.id] ?? ''}
                        onChange={(event) =>
                          setCustomAmounts((prev) => ({
                            ...prev,
                            [member.id]: event.target.value,
                          }))
                        }
                        disabled={submitting}
                      />
                    ) : null}
                  </div>
                )
              })}
            </div>
          </fieldset>

          <button type="submit" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Adding expense...' : 'Add Expense'}
          </button>
        </form>
      )}
    </section>
  )
}
