import { env, exports } from 'cloudflare:workers'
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
  return { email, cookie: res.cookie, user: res.body.user as { id: string; name: string } }
}

describe('payment verification permissions, admin recovery, and activity log', () => {
  it('enforces creator-only verification, supports idempotency, and records activity log', async () => {
    const asha = await registerUser('Asha')
    const ben = await registerUser('Ben')
    const chitra = await registerUser('Chitra')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: asha.cookie,
      body: { name: 'Flat 302' },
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
      body: { title: 'Groceries', totalCents: 900 },
    })
    const billId = String(billRes.body.id)
    const shares = billRes.body.shares as Array<{
      id: string
      memberId: string
      paidAt: string | null
    }>
    const benShare = shares.find((s) => s.paidAt === null)
    if (!benShare) throw new Error('expected unpaid share')

    // Debtor (Ben) cannot mark his own share as paid -> 403
    const benAttempt = await apiFetch(`/api/bills/${billId}/shares/${benShare.id}/pay`, {
      method: 'POST',
      cookie: ben.cookie,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    })
    expect(benAttempt.status).toBe(403)

    // Another member (Chitra) cannot verify Ben's share -> 403
    const chitraAttempt = await apiFetch(`/api/bills/${billId}/shares/${benShare.id}/pay`, {
      method: 'POST',
      cookie: chitra.cookie,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    })
    expect(chitraAttempt.status).toBe(403)

    // Creator (Asha) verifies Ben's share -> 200
    const verifyKey = crypto.randomUUID()
    const ashaVerify = await apiFetch(`/api/bills/${billId}/shares/${benShare.id}/pay`, {
      method: 'POST',
      cookie: asha.cookie,
      headers: { 'Idempotency-Key': verifyKey },
    })
    expect(ashaVerify.status).toBe(200)
    expect(ashaVerify.body.verifiedByUserId).toBe(asha.user.id)
    expect(ashaVerify.body.verifiedByName).toBe('Asha')

    // Replay with same key -> 200
    const replay = await apiFetch(`/api/bills/${billId}/shares/${benShare.id}/pay`, {
      method: 'POST',
      cookie: asha.cookie,
      headers: { 'Idempotency-Key': verifyKey },
    })
    expect(replay.status).toBe(200)
    expect(replay.body.paidAt).toBe(ashaVerify.body.paidAt)

    // Activity log includes home_created, invitation_accepted, expense_created, payment_verified
    const activityRes = await apiFetch(`/api/homes/${homeId}/activity`, { cookie: ben.cookie })
    expect(activityRes.status).toBe(200)
    const actions = (activityRes.body.activity as Array<{ action: string }>).map((a) => a.action)
    expect(actions).toContain('home_created')
    expect(actions).toContain('invitation_accepted')
    expect(actions).toContain('expense_created')
    expect(actions).toContain('payment_verified')

    // Outsider cannot read activity log -> 403
    const outsider = await registerUser('Outsider')
    const outsiderActivity = await apiFetch(`/api/homes/${homeId}/activity`, {
      cookie: outsider.cookie,
    })
    expect(outsiderActivity.status).toBe(403)
  })

  it('allows home admin recovery verification when the expense creator leaves the home', async () => {
    const admin = await registerUser('Asha')
    const ben = await registerUser('Ben')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: admin.cookie,
      body: { name: 'Flat 302' },
    })
    const homeId = String(homeRes.body.id)

    const inv = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { email: ben.email },
    })
    await apiFetch(`/api/invitations/${(inv.body.invitation as { id: string }).id}/respond`, {
      method: 'POST',
      cookie: ben.cookie,
      body: { action: 'accept' },
    })

    // Ben creates an expense
    const billRes = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: ben.cookie,
      body: { title: 'Water', totalCents: 400 },
    })
    const billId = String(billRes.body.id)
    const unpaidShare = (billRes.body.shares as Array<{ id: string; paidAt: string | null }>).find(
      (s) => s.paidAt === null,
    )
    if (!unpaidShare) throw new Error('expected unpaid share')

    // While Ben is still in the home, admin cannot bypass Ben -> 403
    const blocked = await apiFetch(`/api/bills/${billId}/shares/${unpaidShare.id}/pay`, {
      method: 'POST',
      cookie: admin.cookie,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    })
    expect(blocked.status).toBe(403)

    // Simulate Ben leaving the home (user_id unlinked)
    await env.DB.prepare('UPDATE members SET user_id = NULL WHERE home_id = ? AND user_id = ?')
      .bind(homeId, ben.user.id)
      .run()

    // Now home admin can recover and verify the share -> 200
    const recovered = await apiFetch(`/api/bills/${billId}/shares/${unpaidShare.id}/pay`, {
      method: 'POST',
      cookie: admin.cookie,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    })
    expect(recovered.status).toBe(200)
    expect(recovered.body.verifiedByUserId).toBe(admin.user.id)
  })
})
