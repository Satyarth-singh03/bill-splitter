import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

async function apiFetch(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH'
    body?: unknown
    cookie?: string
    headers?: Record<string, string>
  } = {},
) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...options.headers,
  }
  if (options.cookie) {
    headers.cookie = options.cookie
  }

  const response = await exports.default.fetch(
    new Request(`http://localhost${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    }),
  )

  const setCookie = response.headers.get('set-cookie') ?? ''
  const sessionPair = setCookie.split(';')[0] ?? ''
  const json = (await response.json()) as Record<string, unknown>

  return { status: response.status, body: json, cookie: sessionPair }
}

async function registerUser(name: string) {
  const email = `${name.toLowerCase()}.${crypto.randomUUID()}@example.com`
  const res = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: { name, email, password: 'password123', confirmPassword: 'password123' },
  })
  return { email, cookie: res.cookie }
}

describe('security, INR paise rounding, and concurrent verification', () => {
  it('rejects tampered session cookies on protected endpoints', async () => {
    const res = await apiFetch('/api/dashboard', { cookie: 'bs_session=tampered-invalid-token' })
    expect(res.status).toBe(401)
  })

  it('blocks unauthenticated and outsider access across all home endpoints', async () => {
    const owner = await registerUser('Asha')
    const outsider = await registerUser('Eve')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: owner.cookie,
      body: { name: 'Flat 302' },
    })
    const homeId = String(homeRes.body.id)

    for (const path of [
      `/api/homes/${homeId}`,
      `/api/homes/${homeId}/bills`,
      `/api/homes/${homeId}/balances`,
      `/api/homes/${homeId}/settlements`,
      `/api/homes/${homeId}/invitations`,
      `/api/homes/${homeId}/activity`,
    ]) {
      const unauth = await apiFetch(path)
      expect(unauth.status).toBe(401)

      const forbidden = await apiFetch(path, { cookie: outsider.cookie })
      expect(forbidden.status).toBe(403)
    }
  })

  it('splits ₹1,000 (100000 paise) across 3 members as 33334, 33333, 33333 and handles concurrent verification', async () => {
    const asha = await registerUser('Asha')
    const ben = await registerUser('Ben')
    const chitra = await registerUser('Chitra')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: asha.cookie,
      body: { name: 'Hostel Room 12' },
    })
    const homeId = String(homeRes.body.id)

    for (const user of [ben, chitra]) {
      const inv = await apiFetch(`/api/homes/${homeId}/invitations`, {
        method: 'POST',
        cookie: asha.cookie,
        body: { email: user.email },
      })
      await apiFetch(`/api/invitations/${(inv.body.invitation as { id: string }).id}/respond`, {
        method: 'POST',
        cookie: user.cookie,
        body: { action: 'accept' },
      })
    }

    const billRes = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: asha.cookie,
      body: { title: 'Groceries', totalCents: 100000 },
    })
    expect(billRes.status).toBe(201)

    const shares = billRes.body.shares as Array<{
      id: string
      amountCents: number
      paidAt: string | null
    }>
    expect(shares.map((s) => s.amountCents)).toEqual([33334, 33333, 33333])

    const benShare = shares[1]
    if (!benShare) throw new Error('missing share')

    const [r1, r2] = await Promise.all([
      apiFetch(`/api/bills/${String(billRes.body.id)}/shares/${benShare.id}/pay`, {
        method: 'POST',
        cookie: asha.cookie,
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      }),
      apiFetch(`/api/bills/${String(billRes.body.id)}/shares/${benShare.id}/pay`, {
        method: 'POST',
        cookie: asha.cookie,
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      }),
    ])

    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([200, 409])
  })
})
