import { generateSessionToken, hashSessionToken } from '../auth/crypto'
import { AppError } from '../errors'
import type { User } from '../types'

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000
const RATE_LIMIT_MAX_ATTEMPTS = 5
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000

type UserRow = {
  id: string
  name: string
  email: string
  password_hash: string
  password_salt: string
}

type RateLimitRow = {
  key: string
  attempts: number
  window_start: string
  locked_until: string | null
}

export async function createUser(
  db: D1Database,
  input: { name: string; email: string; passwordHash: string; passwordSalt: string },
): Promise<User> {
  const id = crypto.randomUUID()
  try {
    await db
      .prepare(
        'INSERT INTO users (id, name, email, password_hash, password_salt) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(id, input.name, input.email, input.passwordHash, input.passwordSalt)
      .run()
    return { id, name: input.name, email: input.email }
  } catch (err) {
    const message = err instanceof Error ? err.message : ''
    if (message.includes('UNIQUE constraint failed')) {
      throw new AppError(409, 'An account with this email already exists')
    }
    throw err
  }
}

export async function findUserWithCredentialsByEmail(
  db: D1Database,
  email: string,
): Promise<(User & { passwordHash: string; passwordSalt: string }) | null> {
  const row = await db
    .prepare('SELECT id, name, email, password_hash, password_salt FROM users WHERE email = ?')
    .bind(email)
    .first<UserRow>()

  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
  }
}

export async function createSession(db: D1Database, userId: string): Promise<string> {
  const rawToken = generateSessionToken()
  const tokenHash = await hashSessionToken(rawToken)
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString()

  await db
    .prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(tokenHash, userId, expiresAt)
    .run()

  return rawToken
}

export async function findSessionUser(db: D1Database, rawToken: string): Promise<User | null> {
  const tokenHash = await hashSessionToken(rawToken)
  const nowIso = new Date().toISOString()

  const row = await db
    .prepare(
      `SELECT u.id, u.name, u.email
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ?`,
    )
    .bind(tokenHash, nowIso)
    .first<{ id: string; name: string; email: string }>()

  if (!row) return null
  return { id: row.id, name: row.name, email: row.email }
}

export async function deleteSession(db: D1Database, rawToken: string): Promise<void> {
  const tokenHash = await hashSessionToken(rawToken)
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(tokenHash).run()
}

export async function assertLoginAllowed(db: D1Database, email: string): Promise<void> {
  const key = `login:${email}`
  const row = await db
    .prepare(
      'SELECT key, attempts, window_start, locked_until FROM login_rate_limits WHERE key = ?',
    )
    .bind(key)
    .first<RateLimitRow>()

  if (!row?.locked_until) return

  if (row.locked_until > new Date().toISOString()) {
    throw new AppError(429, 'Too many login attempts. Please try again in 15 minutes.')
  }
}

export async function recordFailedLogin(db: D1Database, email: string): Promise<void> {
  const key = `login:${email}`
  const now = Date.now()
  const nowIso = new Date(now).toISOString()
  const windowCutoffIso = new Date(now - RATE_LIMIT_WINDOW_MS).toISOString()

  const row = await db
    .prepare(
      'SELECT key, attempts, window_start, locked_until FROM login_rate_limits WHERE key = ?',
    )
    .bind(key)
    .first<RateLimitRow>()

  if (!row || row.window_start < windowCutoffIso) {
    await db
      .prepare(
        `INSERT INTO login_rate_limits (key, attempts, window_start, locked_until)
         VALUES (?, 1, ?, NULL)
         ON CONFLICT(key) DO UPDATE SET attempts = 1, window_start = excluded.window_start, locked_until = NULL`,
      )
      .bind(key, nowIso)
      .run()
    return
  }

  const nextAttempts = row.attempts + 1
  const lockedUntil =
    nextAttempts >= RATE_LIMIT_MAX_ATTEMPTS
      ? new Date(now + RATE_LIMIT_WINDOW_MS).toISOString()
      : null

  await db
    .prepare('UPDATE login_rate_limits SET attempts = ?, locked_until = ? WHERE key = ?')
    .bind(nextAttempts, lockedUntil, key)
    .run()
}

export async function clearLoginRateLimit(db: D1Database, email: string): Promise<void> {
  await db.prepare('DELETE FROM login_rate_limits WHERE key = ?').bind(`login:${email}`).run()
}
