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
    body: {
      name,
      email,
      password: 'password123',
      confirmPassword: 'password123',
    },
  })
  return { email, cookie: res.cookie, user: res.body.user as { id: string; name: string } }
}

describe('home membership and invitation workflow', () => {
  it('lets an admin invite a registered user, accept it, join the home, and notify the admin', async () => {
    const admin = await registerUser('Asha')
    const invitee = await registerUser('Ben')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: admin.cookie,
      body: { name: 'Flat 302' },
    })
    const homeId = String(homeRes.body.id)

    // Invitee cannot access the home before accepting
    const beforeAccept = await apiFetch(`/api/homes/${homeId}`, { cookie: invitee.cookie })
    expect(beforeAccept.status).toBe(403)

    // Admin sends invitation
    const inviteRes = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { email: invitee.email },
    })
    expect(inviteRes.status).toBe(201)
    const invitation = inviteRes.body.invitation as { id: string; status: string }
    expect(invitation.status).toBe('pending')

    // Invitee sees pending invitation on dashboard & invitations list
    const dashBefore = await apiFetch('/api/dashboard', { cookie: invitee.cookie })
    expect(dashBefore.body.pendingInvitationsCount).toBe(1)

    // Invitee accepts invitation
    const acceptRes = await apiFetch(`/api/invitations/${invitation.id}/respond`, {
      method: 'POST',
      cookie: invitee.cookie,
      body: { action: 'accept' },
    })
    expect(acceptRes.status).toBe(200)
    expect((acceptRes.body.invitation as { status: string }).status).toBe('accepted')

    // Invitee can now access the home and appears in memberHomes on dashboard
    const afterAccept = await apiFetch(`/api/homes/${homeId}`, { cookie: invitee.cookie })
    expect(afterAccept.status).toBe(200)
    const members = afterAccept.body.members as Array<{ name: string; role: string }>
    expect(members.map((m) => [m.name, m.role])).toEqual([
      ['Asha', 'admin'],
      ['Ben', 'member'],
    ])

    const dashAfter = await apiFetch('/api/dashboard', { cookie: invitee.cookie })
    expect((dashAfter.body.memberHomes as Array<{ id: string }>).map((h) => h.id)).toContain(homeId)

    // Admin received an acceptance notification
    const adminNotifs = await apiFetch('/api/notifications', { cookie: admin.cookie })
    const notifications = adminNotifs.body.notifications as Array<{ type: string; message: string }>
    expect(notifications.some((n) => n.type === 'invitation_accepted')).toBe(true)
  })

  it('rejects invitation without adding membership and notifies admin', async () => {
    const admin = await registerUser('Asha')
    const invitee = await registerUser('Chitra')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: admin.cookie,
      body: { name: 'Flat 4B' },
    })
    const homeId = String(homeRes.body.id)

    const inviteRes = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { email: invitee.email },
    })
    const invitationId = (inviteRes.body.invitation as { id: string }).id

    const rejectRes = await apiFetch(`/api/invitations/${invitationId}/respond`, {
      method: 'POST',
      cookie: invitee.cookie,
      body: { action: 'reject' },
    })
    expect(rejectRes.status).toBe(200)

    const accessAfterReject = await apiFetch(`/api/homes/${homeId}`, { cookie: invitee.cookie })
    expect(accessAfterReject.status).toBe(403)

    const adminNotifs = await apiFetch('/api/notifications', { cookie: admin.cookie })
    const notifications = adminNotifs.body.notifications as Array<{ type: string }>
    expect(notifications.some((n) => n.type === 'invitation_rejected')).toBe(true)
  })

  it('prevents duplicate invitations, non-admin invites, and unregistered emails', async () => {
    const admin = await registerUser('Asha')
    const member = await registerUser('Ben')
    const third = await registerUser('Dev')

    const homeRes = await apiFetch('/api/homes', {
      method: 'POST',
      cookie: admin.cookie,
      body: { name: 'Apartment A' },
    })
    const homeId = String(homeRes.body.id)

    // Unregistered email -> 404
    const missingUser = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { email: 'nobody@example.com' },
    })
    expect(missingUser.status).toBe(404)

    // First invite succeeds
    const invite1 = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { email: member.email },
    })
    expect(invite1.status).toBe(201)

    // Duplicate pending invite -> 409
    const inviteDup = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { email: member.email },
    })
    expect(inviteDup.status).toBe(409)

    // Accept invite
    const invId = (invite1.body.invitation as { id: string }).id
    await apiFetch(`/api/invitations/${invId}/respond`, {
      method: 'POST',
      cookie: member.cookie,
      body: { action: 'accept' },
    })

    // Inviting existing member -> 409
    const inviteExisting = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: admin.cookie,
      body: { email: member.email },
    })
    expect(inviteExisting.status).toBe(409)

    // Non-admin member cannot invite others -> 403
    const nonAdminInvite = await apiFetch(`/api/homes/${homeId}/invitations`, {
      method: 'POST',
      cookie: member.cookie,
      body: { email: third.email },
    })
    expect(nonAdminInvite.status).toBe(403)
  })
})
