import { describe, expect, it } from 'vitest'
import { call, createBill, createHome, type Share } from './helpers'

describe('payment concurrency and edge cases', () => {
  it('allows only one request to win when two concurrent requests use different keys', async () => {
    const { homeId } = await createHome(['Asha', 'Ben'])
    const bill = await createBill(homeId, 1000)
    const firstShare = bill.body.shares[0]
    if (!firstShare) throw new Error('expected first share')

    const [resA, resB] = await Promise.all([
      call<Share | { error: string }>(
        'POST',
        `/api/bills/${bill.body.id}/shares/${firstShare.id}/pay`,
        {
          headers: { 'Idempotency-Key': crypto.randomUUID() },
        },
      ),
      call<Share | { error: string }>(
        'POST',
        `/api/bills/${bill.body.id}/shares/${firstShare.id}/pay`,
        {
          headers: { 'Idempotency-Key': crypto.randomUUID() },
        },
      ),
    ])

    const statuses = [resA.status, resB.status].sort((a, b) => a - b)
    expect(statuses).toEqual([200, 409])
  })

  it('returns identical paidAt when two concurrent requests share the same Idempotency-Key', async () => {
    const { homeId } = await createHome(['Asha', 'Ben'])
    const bill = await createBill(homeId, 1000)
    const firstShare = bill.body.shares[0]
    if (!firstShare) throw new Error('expected first share')

    const key = crypto.randomUUID()
    const [resA, resB] = await Promise.all([
      call<Share>('POST', `/api/bills/${bill.body.id}/shares/${firstShare.id}/pay`, {
        headers: { 'Idempotency-Key': key },
      }),
      call<Share>('POST', `/api/bills/${bill.body.id}/shares/${firstShare.id}/pay`, {
        headers: { 'Idempotency-Key': key },
      }),
    ])

    expect(resA.status).toBe(200)
    expect(resB.status).toBe(200)
    expect(resA.body.paidAt).toEqual(expect.any(String))
    expect(resB.body.paidAt).toBe(resA.body.paidAt)
  })

  it('rejects whitespace-only Idempotency-Key with 400', async () => {
    const { homeId } = await createHome(['Asha'])
    const bill = await createBill(homeId, 500)
    const firstShare = bill.body.shares[0]
    if (!firstShare) throw new Error('expected first share')

    const res = await call<{ error: string }>(
      'POST',
      `/api/bills/${bill.body.id}/shares/${firstShare.id}/pay`,
      { headers: { 'Idempotency-Key': '   ' } },
    )

    expect(res.status).toBe(400)
  })

  it('returns 404 when share belongs to a different bill', async () => {
    const { homeId } = await createHome(['Asha'])
    const bill1 = await createBill(homeId, 500)
    const bill2 = await createBill(homeId, 500)
    const shareFromBill1 = bill1.body.shares[0]
    if (!shareFromBill1) throw new Error('expected share')

    const res = await call<{ error: string }>(
      'POST',
      `/api/bills/${bill2.body.id}/shares/${shareFromBill1.id}/pay`,
      { headers: { 'Idempotency-Key': crypto.randomUUID() } },
    )

    expect(res.status).toBe(404)
  })
})
