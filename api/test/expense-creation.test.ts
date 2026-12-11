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

describe('expense creation with payer and participant selection', () => {
  it('records distinct paid-by vs added-by and excludes non-participating members', async () => {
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
    const ashaMember = members.find((m) => m.name === 'Asha')
    const benMember = members.find((m) => m.name === 'Ben')
    const chitraMember = members.find((m) => m.name === 'Chitra')
    const devMember = members.find((m) => m.name === 'Dev')
    if (!ashaMember || !benMember || !chitraMember || !devMember) {
      throw new Error('missing members')
    }

    // Asha adds the expense, Ben physically paid, Dev is travelling (excluded)
    const billRes = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: asha.cookie,
      body: {
        title: 'Groceries',
        description: 'Weekly vegetables and milk',
        category: 'Groceries',
        expenseDate: '2026-12-11',
        totalCents: 1000,
        paidByMemberId: benMember.id,
        participantMemberIds: [ashaMember.id, benMember.id, chitraMember.id],
      },
    })

    expect(billRes.status).toBe(201)
    const shares = billRes.body.shares as Array<{
      memberId: string
      amountCents: number
      paidAt: string | null
    }>
    expect(shares.map((s) => s.memberId)).toEqual([ashaMember.id, benMember.id, chitraMember.id])
    expect(shares.map((s) => s.amountCents)).toEqual([334, 333, 333])
    expect(shares.some((s) => s.memberId === devMember.id)).toBe(false)
    // Payer's own share is marked settled, others unpaid
    expect(shares.find((s) => s.memberId === benMember.id)?.paidAt).toEqual(expect.any(String))
    expect(shares.find((s) => s.memberId === ashaMember.id)?.paidAt).toBeNull()
  })

  it('rejects empty participant list or unknown member IDs with 422', async () => {
    const asha = await registerUser('Asha')
    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: asha.cookie,
      body: { name: 'Flat 302' },
    })
    const homeId = String(homeRes.body.id)

    const emptyParticipants = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: asha.cookie,
      body: { title: 'Rent', totalCents: 1000, participantMemberIds: [] },
    })
    expect(emptyParticipants.status).toBe(422)

    const badPayer = await apiFetch(`/api/homes/${homeId}/bills`, {
      method: 'POST',
      cookie: asha.cookie,
      body: { title: 'Rent', totalCents: 1000, paidByMemberId: 'foreign-member' },
    })
    expect(badPayer.status).toBe(422)
  })
})
