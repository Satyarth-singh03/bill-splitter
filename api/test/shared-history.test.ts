import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

async function apiFetch(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; cookie?: string } = {},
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

describe('shared home dashboard and expense history', () => {
  it('shows the exact same shared expense history to all home members', async () => {
    const asha = await registerUser('Asha')
    const ben = await registerUser('Ben')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: asha.cookie,
      body: { name: 'Flat 302' },
    })
    const homeId = String(homeRes.body.id)

    const inv = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: asha.cookie,
      body: { email: ben.email },
    })
    await apiFetch(`/api/invitations/${(inv.body.invitation as { id: string }).id}/respond`, {
      method: 'POST',
      cookie: ben.cookie,
      body: { action: 'accept' },
    })

    // Asha adds Groceries
    await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: asha.cookie,
      body: { title: 'Groceries', totalCents: 1000 },
    })

    // Ben adds Electricity
    await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: ben.cookie,
      body: { title: 'Electricity', totalCents: 800 },
    })

    const ashaView = await apiFetch(`/api/homes/${homeId}/bills`, { cookie: asha.cookie })
    const benView = await apiFetch(`/api/homes/${homeId}/bills`, { cookie: ben.cookie })

    expect(ashaView.status).toBe(200)
    expect(benView.status).toBe(200)
    expect(ashaView.body.bills).toEqual(benView.body.bills)

    const bills = ashaView.body.bills as Array<{
      title: string
      createdByName: string
      paidByName: string
      splitMethod: string
      shares: Array<{ memberName: string }>
    }>
    expect(bills).toHaveLength(2)
    expect(bills.map((b) => [b.title, b.createdByName, b.paidByName, b.splitMethod])).toEqual(
      expect.arrayContaining([
        ['Groceries', 'Asha', 'Asha', 'equal'],
        ['Electricity', 'Ben', 'Ben', 'equal'],
      ]),
    )
    expect(bills[0]?.shares.map((s) => s.memberName)).toEqual(['Asha', 'Ben'])
  })
})
