import type { Context, Next } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { AppError } from '../errors'
import { findSessionUser } from '../repositories/auth'
import type { AppVariables, User } from '../types'

export const SESSION_COOKIE_NAME = 'bs_session'
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60

export function setSessionCookie(c: Context, rawToken: string): void {
  const isHttps = c.req.url.startsWith('https://')
  setCookie(c, SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: isHttps,
  })
}

export function clearSessionCookie(c: Context): void {
  const isHttps = c.req.url.startsWith('https://')
  deleteCookie(c, SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: isHttps,
  })
}

export async function optionalAuth(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next,
): Promise<void> {
  const rawToken = getCookie(c, SESSION_COOKIE_NAME)
  if (!rawToken) {
    c.set('user', null)
    await next()
    return
  }

  const user = await findSessionUser(c.env.DB, rawToken)
  c.set('user', user)
  await next()
}

export function requireUser(c: Context<{ Bindings: Env; Variables: AppVariables }>): User {
  const user = c.get('user')
  if (!user) {
    throw new AppError(401, 'Please log in to continue')
  }
  return user
}
