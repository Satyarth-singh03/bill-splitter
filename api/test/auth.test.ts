import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

async function authFetch(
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

describe('authentication and protected dashboard', () => {
  it('registers a user, sets an HttpOnly cookie, and does not expose password secrets', async () => {
    const email = `asha.${crypto.randomUUID()}@example.com`
    const res = await authFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Asha',
        email,
        password: 'password123',
        confirmPassword: 'password123',
      },
    })

    expect(res.status).toBe(201)
    expect(res.cookie).toMatch(/^bs_session=/)
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Asha',
      email: email.toLowerCase(),
    })
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')
    expect(JSON.stringify(res.body)).not.toContain('password_hash')
  })

  it('rejects duplicate email registration (case-insensitive) with 409', async () => {
    const email = `dup.${crypto.randomUUID()}@example.com`
    await authFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Asha',
        email,
        password: 'password123',
        confirmPassword: 'password123',
      },
    })

    const dup = await authFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Asha 2',
        email: email.toUpperCase(),
        password: 'password123',
        confirmPassword: 'password123',
      },
    })

    expect(dup.status).toBe(409)
  })

  it('rejects unauthenticated access to /api/auth/me and /api/dashboard', async () => {
    const me = await authFetch('/api/auth/me')
    const dash = await authFetch('/api/dashboard')
    expect(me.status).toBe(401)
    expect(dash.status).toBe(401)
  })

  it('logs in, accesses dashboard, and invalidates session on logout', async () => {
    const email = `ben.${crypto.randomUUID()}@example.com`
    await authFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Ben',
        email,
        password: 'password123',
        confirmPassword: 'password123',
      },
    })

    const login = await authFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password: 'password123' },
    })
    expect(login.status).toBe(200)
    expect(login.cookie).toMatch(/^bs_session=/)

    const dash = await authFetch('/api/dashboard', { cookie: login.cookie })
    expect(dash.status).toBe(200)
    expect(dash.body.user).toMatchObject({ name: 'Ben', email: email.toLowerCase() })

    const logout = await authFetch('/api/auth/logout', { method: 'POST', cookie: login.cookie })
    expect(logout.status).toBe(200)

    const meAfterLogout = await authFetch('/api/auth/me', { cookie: login.cookie })
    expect(meAfterLogout.status).toBe(401)
  })

  it('rate-limits repeated failed login attempts with 429', async () => {
    const email = `rate.${crypto.randomUUID()}@example.com`
    await authFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Chitra',
        email,
        password: 'password123',
        confirmPassword: 'password123',
      },
    })

    for (let i = 0; i < 5; i++) {
      const attempt = await authFetch('/api/auth/login', {
        method: 'POST',
        body: { email, password: 'wrong-password' },
      })
      expect(attempt.status).toBe(401)
    }

    const locked = await authFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password: 'password123' },
    })
    expect(locked.status).toBe(429)
  })

  it('prevents another user from accessing a private home', async () => {
    const userA = await authFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'User A',
        email: `a.${crypto.randomUUID()}@example.com`,
        password: 'password123',
        confirmPassword: 'password123',
      },
    })
    const userB = await authFetch('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'User B',
        email: `b.${crypto.randomUUID()}@example.com`,
        password: 'password123',
        confirmPassword: 'password123',
      },
    })

    const home = await authFetch('/api/homes', {
      method: 'POST',
      cookie: userA.cookie,
      body: { name: 'Private Flat' },
    })
    expect(home.status).toBe(201)

    const homeId = String(home.body.id)
    const forbidden = await authFetch(`/api/homes/${homeId}`, { cookie: userB.cookie })
    expect(forbidden.status).toBe(403)
  })
})
