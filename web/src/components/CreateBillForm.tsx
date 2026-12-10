import { type FormEvent, useState } from 'react'
import { formatCents, parseDollarsToCents } from '../utils/format'

type CreateBillFormProps = {
  memberCount: number
  onCreateBill: (title: string, totalCents: number) => Promise<void>
}

export function CreateBillForm({ memberCount, onCreateBill }: CreateBillFormProps) {
  const [title, setTitle] = useState('')
  const [amountText, setAmountText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const parsedCents = parseDollarsToCents(amountText)
  const hasMembers = memberCount > 0

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!hasMembers) {
      setError('Add at least one member before creating a bill.')
      return
    }

    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Please enter a bill title.')
      return
    }

    if (parsedCents === null) {
      setError('Enter a valid positive amount (e.g. 10.00).')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await onCreateBill(trimmedTitle, parsedCents)
      setTitle('')
      setAmountText('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bill.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card" aria-labelledby="create-bill-heading">
      <h2 id="create-bill-heading">Add Bill</h2>

      {!hasMembers ? (
        <p className="muted">Add at least one member to this home before adding a bill.</p>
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
            <label htmlFor="bill-amount">Amount (USD)</label>
            <input
              id="bill-amount"
              type="text"
              inputMode="decimal"
              placeholder="e.g. 10.00"
              value={amountText}
              onChange={(event) => setAmountText(event.target.value)}
              disabled={submitting}
            />
            {parsedCents !== null ? (
              <span className="muted">
                Splits {formatCents(parsedCents)} ({parsedCents} cents) across {memberCount}{' '}
                {memberCount === 1 ? 'member' : 'members'}
              </span>
            ) : null}
          </div>

          <button type="submit" disabled={submitting}>
            {submitting ? 'Adding bill...' : 'Add Bill'}
          </button>
        </form>
      )}
    </section>
  )
}
