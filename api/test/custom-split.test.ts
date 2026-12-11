import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

async function apiFetch(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; cookie?: string } = {},
) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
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

describe('custom splitting and expense editing permissions', () => {
  it('supports custom unequal shares and rejects mismatched totals', async () => {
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

    const homeDetails = await apiFetch(`/api/homes/${homeId}`, { cookie: asha.cookie })
    const members = homeDetails.body.members as Array<{ id: string; name: string }>
    const ashaM = members.find((m) => m.name === 'Asha')
    const benM = members.find((m) => m.name === 'Ben')
    const chitraM = members.find((m) => m.name === 'Chitra')
    if (!ashaM || !benM || !chitraM) throw new Error('missing members')

    // Mismatched sum -> 422
    const badCustom = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: asha.cookie,
      body: {
        title: 'Dinner',
        totalCents: 1000,
        splitMethod: 'custom',
        customShares: [
          { memberId: ashaM.id, amountCents: 600 },
          { memberId: benM.id, amountCents: 300 },
        ],
      },
    })
    expect(badCustom.status).toBe(422)

    // Valid custom split excluding Chitra -> 201
    const goodCustom = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: asha.cookie,
      body: {
        title: 'Dinner',
        totalCents: 1000,
        splitMethod: 'custom',
        paidByMemberId: ashaM.id,
        customShares: [
          { memberId: ashaM.id, amountCents: 700 },
          { memberId: benM.id, amountCents: 300 },
        ],
      },
    })
    expect(goodCustom.status).toBe(201)
    expect(goodCustom.body.splitMethod).toBe('custom')
    const shares = goodCustom.body.shares as Array<{ memberId: string; amountCents: number }>
    expect(shares).toHaveLength(2)
    expect(shares.map((s) => [s.memberId, s.amountCents])).toEqual([
      [ashaM.id, 700],
      [benM.id, 300],
    ])
  })

  it('allows only the expense creator or home admin to edit expense metadata', async () => {
    const admin = await registerUser('Asha')
    const ben = await registerUser('Ben')
    const chitra = await registerUser('Chitra')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: admin.cookie,
      body: { name: 'Flat 302' },
    })
    const homeId = String(homeRes.body.id)

    for (const user of [ben, chitra]) {
      const inv = await apiFetch(`/api/homes/${homeId}/invitations`, {
        method: 'POST',
        cookie: admin.cookie,
        body: { email: user.email },
      })
      await apiFetch(`/api/invitations/${(inv.body.invitation as { id: string }).id}/respond`, {
        method: 'POST',
        cookie: user.cookie,
        body: { action: 'accept' },
      })
    }

    // Ben creates an expense
    const billRes = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: ben.cookie,
      body: { title: 'Internet', totalCents: 600 },
    })
    const billId = String(billRes.body.id)

    // Chitra (neither creator nor admin) cannot edit -> 403
    const chitraEdit = await apiFetch(`/api/homes/${homeId}/bills/${billId}`, {
      method: 'PATCH',
      cookie: chitra.cookie,
      body: { title: 'Hacked', category: 'General', expenseDate: '2026-12-11' },
    })
    expect(chitraEdit.status).toBe(403)

    // Ben (creator) can edit -> 200
    const benEdit = await apiFetch(`/api/homes/${homeId}/bills/${billId}`, {
      method: 'PATCH',
      cookie: ben.cookie,
      body: {
        title: 'Fiber Internet',
        description: 'Monthly broadband',
        category: 'Internet',
        expenseDate: '2026-12-11',
      },
    })
    expect(benEdit.status).toBe(200)
    expect(benEdit.body.title).toBe('Fiber Internet')
  })
})
