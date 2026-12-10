import { describe, expect, it } from 'vitest'
import { type Balance, call, createBill, createHome } from './helpers'

describe('balances edge cases', () => {
  it('returns an empty list for a home with no members', async () => {
    const { homeId } = await createHome([])
    const res = await call<{ balances: Balance[] }>('GET', `/api/homes/${homeId}/balances`)

    expect(res.status).toBe(200)
    expect(res.body.balances).toEqual([])
  })

  it('returns zero balances for all members when a home has no bills', async () => {
    const { homeId, members } = await createHome(['Asha', 'Ben'])
    const res = await call<{ balances: Balance[] }>('GET', `/api/homes/${homeId}/balances`)

    expect(res.status).toBe(200)
    expect(res.body.balances).toEqual([
      { memberId: members[0]?.id, name: 'Asha', outstandingCents: 0 },
      { memberId: members[1]?.id, name: 'Ben', outstandingCents: 0 },
    ])
  })

  it('keeps members in the list with 0 outstandingCents once all their shares are paid', async () => {
    const { homeId, members } = await createHome(['Asha', 'Ben'])
    const bill = await createBill(homeId, 1000)

    for (const share of bill.body.shares) {
      await call('POST', `/api/bills/${bill.body.id}/shares/${share.id}/pay`, {
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      })
    }

    const res = await call<{ balances: Balance[] }>('GET', `/api/homes/${homeId}/balances`)
    expect(res.status).toBe(200)
    expect(res.body.balances).toEqual([
      { memberId: members[0]?.id, name: 'Asha', outstandingCents: 0 },
      { memberId: members[1]?.id, name: 'Ben', outstandingCents: 0 },
    ])
  })
})
