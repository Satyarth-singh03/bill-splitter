import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

async function apiFetch(
  path: string,
  options: {
    method?: 'GET' | 'POST'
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

describe('net balances and simplified settlements', () => {
  it('calculates combined net balances, simplified settlements, and updates on verification without double counting', async () => {
    const asha = await registerUser('Asha')
    const ben = await registerUser('Ben')
    const chitra = await registerUser('Chitra')
    const dev = await registerUser('Dev')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: asha.cookie,
      body: { name: 'Flat 302' },
    })
    const homeId = String(homeRes.body.id)

    for (const user of [ben, chitra, dev]) {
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

    // Asha pays 100000 paise (₹1,000) shared equally among 4 (25000 each)
    await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: asha.cookie,
      body: { title: 'Groceries', totalCents: 100000, paidByMemberId: ashaM.id },
    })

    // Ben pays 40000 paise (₹400) shared equally among 4 (10000 each)
    const bill2 = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: ben.cookie,
      body: { title: 'Electricity', totalCents: 40000, paidByMemberId: benM.id },
    })

    const summary = await apiFetch(`/api/homes/${homeId}/settlements`, { cookie: asha.cookie })
    expect(summary.status).toBe(200)

    const netBalances = summary.body.netBalances as Array<{
      name: string
      netCents: number
      totalPaidCents: number
      totalShareCents: number
    }>
    expect(netBalances.map((b) => [b.name, b.netCents])).toEqual([
      ['Asha', 65000],
      ['Ben', 5000],
      ['Chitra', -35000],
      ['Dev', -35000],
    ])

    // Sum of all net balances must be 0
    expect(netBalances.reduce((acc, b) => acc + b.netCents, 0)).toBe(0)

    const settlements = summary.body.settlements as Array<{
      fromName: string
      toName: string
      amountCents: number
    }>
    expect(settlements.reduce((acc, s) => acc + s.amountCents, 0)).toBe(70000)

    // Verify Chitra's 10000 paise share on Bill 2 (paid by Ben)
    const chitraShareBill2 = (bill2.body.shares as Array<{ id: string; memberId: string }>).find(
      (s) => s.memberId === chitraM.id,
    )
    if (!chitraShareBill2) throw new Error('missing Chitra share')

    await apiFetch(`/api/bills/${String(bill2.body.id)}/shares/${chitraShareBill2.id}/pay`, {
      method: 'POST',
      cookie: ben.cookie,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    })

    const afterVerify = await apiFetch(`/api/homes/${homeId}/settlements`, { cookie: asha.cookie })
    const updatedNets = afterVerify.body.netBalances as Array<{ name: string; netCents: number }>
    expect(updatedNets.map((b) => [b.name, b.netCents])).toEqual([
      ['Asha', 65000],
      ['Ben', -5000],
      ['Chitra', -25000],
      ['Dev', -35000],
    ])

    // Dashboard reflects live totals
    const dashAsha = await apiFetch('/api/dashboard', { cookie: asha.cookie })
    expect(dashAsha.body.netBalancePaise).toBe(65000)
    expect(dashAsha.body.totalOutstandingPaise).toBe(10000)
  })
})
