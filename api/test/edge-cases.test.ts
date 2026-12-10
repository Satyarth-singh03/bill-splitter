import { env, exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { call, createHome } from './helpers'

describe('validation, error handling, and database constraints', () => {
  it('returns ok from /api/health', async () => {
    const res = await call<{ status: string }>('GET', '/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok' })
  })

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await call<{ error: string }>('GET', '/api/does-not-exist')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Not found' })
  })

  it('rejects malformed JSON with 400 JSON error', async () => {
    const response = await exports.default.fetch(
      new Request('http://localhost/api/homes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad json',
      }),
    )
    const body = (await response.json()) as { error: string }
    expect(response.status).toBe(400)
    expect(body.error).toEqual(expect.any(String))
  })

  it.each(['', '   ', null, 123])('rejects invalid home name %j', async (name) => {
    const res = await call<{ error: string }>('POST', '/api/homes', { body: { name } })
    expect(res.status).toBe(400)
    expect(res.body.error).toEqual(expect.any(String))
  })

  it.each(['', '   ', null, 123])('rejects invalid member name %j', async (name) => {
    const { homeId } = await createHome([])
    const res = await call<{ error: string }>('POST', `/api/homes/${homeId}/members`, {
      body: { name },
    })
    expect(res.status).toBe(400)
    expect(res.body.error).toEqual(expect.any(String))
  })

  it.each(['', '   ', null])('rejects invalid bill title %j', async (title) => {
    const { homeId } = await createHome(['Asha'])
    const res = await call<{ error: string }>('POST', `/api/homes/${homeId}/bills`, {
      body: { title, totalCents: 1000 },
    })
    expect(res.status).toBe(400)
    expect(res.body.error).toEqual(expect.any(String))
  })

  it('enforces database CHECK and UNIQUE constraints', async () => {
    const { homeId, members } = await createHome(['Asha'])
    const memberId = members[0]?.id
    if (!memberId) throw new Error('expected member')

    await expect(
      env.DB.prepare('INSERT INTO bills (id, home_id, title, total_cents) VALUES (?, ?, ?, ?)')
        .bind('b-bad-total', homeId, 'Zero', 0)
        .run(),
    ).rejects.toThrow()

    await env.DB.prepare('INSERT INTO bills (id, home_id, title, total_cents) VALUES (?, ?, ?, ?)')
      .bind('b-valid', homeId, 'Valid', 100)
      .run()

    await expect(
      env.DB.prepare(
        'INSERT INTO bill_shares (id, bill_id, member_id, amount_cents) VALUES (?, ?, ?, ?)',
      )
        .bind('s-neg', 'b-valid', memberId, -1)
        .run(),
    ).rejects.toThrow()

    await expect(
      env.DB.prepare(
        'INSERT INTO bill_shares (id, bill_id, member_id, amount_cents, paid_at) VALUES (?, ?, ?, ?, ?)',
      )
        .bind('s-inconsistent', 'b-valid', memberId, 100, new Date().toISOString())
        .run(),
    ).rejects.toThrow()
  })
})
