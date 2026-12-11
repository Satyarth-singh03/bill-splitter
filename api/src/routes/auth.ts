import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { hashPassword, verifyPassword } from '../auth/crypto'
import {
  clearSessionCookie,
  requireUser,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from '../auth/middleware'
import { AppError, parseJsonBody } from '../errors'
import {
  assertLoginAllowed,
  clearLoginRateLimit,
  createSession,
  createUser,
  deleteSession,
  findUserWithCredentialsByEmail,
  recordFailedLogin,
} from '../repositories/auth'
import { getUserDashboardTotals } from '../repositories/balances'
import { listCreatedAndJoinedHomes } from '../repositories/homes'
import { countPendingInvitationsForUser } from '../repositories/invitations'
import type { AppVariables } from '../types'
import { validateEmail, validateNonEmptyName, validatePassword } from '../validation'

export const authRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

authRoutes.post('/api/auth/register', async (c) => {
  const body = await parseJsonBody(c)
  const name = validateNonEmptyName(body.name, 'Name')
  const email = validateEmail(body.email)
  const password = validatePassword(body.password)

  if (body.confirmPassword !== password) {
    throw new AppError(400, 'Passwords do not match')
  }

  const { hash, salt } = await hashPassword(password)
  const user = await createUser(c.env.DB, {
    name,
    email,
    passwordHash: hash,
    passwordSalt: salt,
  })

  const token = await createSession(c.env.DB, user.id)
  setSessionCookie(c, token)

  return c.json({ user }, 201)
})

authRoutes.post('/api/auth/login', async (c) => {
  const body = await parseJsonBody(c)
  const email = validateEmail(body.email)
  if (typeof body.password !== 'string' || body.password.length === 0) {
    throw new AppError(400, 'Password is required')
  }

  await assertLoginAllowed(c.env.DB, email)

  const existing = await findUserWithCredentialsByEmail(c.env.DB, email)
  if (!existing) {
    await recordFailedLogin(c.env.DB, email)
    throw new AppError(401, 'Invalid email or password')
  }

  const valid = await verifyPassword(body.password, existing.passwordHash, existing.passwordSalt)
  if (!valid) {
    await recordFailedLogin(c.env.DB, email)
    throw new AppError(401, 'Invalid email or password')
  }

  await clearLoginRateLimit(c.env.DB, email)
  const token = await createSession(c.env.DB, existing.id)
  setSessionCookie(c, token)

  return c.json(
    {
      user: {
        id: existing.id,
        name: existing.name,
        email: existing.email,
      },
    },
    200,
  )
})

authRoutes.post('/api/auth/logout', async (c) => {
  const rawToken = getCookie(c, SESSION_COOKIE_NAME)
  if (rawToken) {
    await deleteSession(c.env.DB, rawToken)
  }
  clearSessionCookie(c)
  return c.json({ ok: true }, 200)
})

authRoutes.get('/api/auth/me', (c) => {
  const user = requireUser(c)
  return c.json({ user }, 200)
})

authRoutes.get('/api/dashboard', async (c) => {
  const user = requireUser(c)
  const [{ createdHomes, memberHomes }, pendingInvitationsCount, totals] = await Promise.all([
    listCreatedAndJoinedHomes(c.env.DB, user.id),
    countPendingInvitationsForUser(c.env.DB, user.id),
    getUserDashboardTotals(c.env.DB, user),
  ])
  return c.json(
    {
      user,
      createdHomes,
      memberHomes,
      pendingInvitationsCount,
      totalOutstandingPaise: totals.totalOutstandingPaise,
      netBalancePaise: totals.netBalancePaise,
    },
    200,
  )
})
