import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

export class AppError extends Error {
  readonly status: ContentfulStatusCode

  constructor(status: ContentfulStatusCode, message: string) {
    super(message)
    this.name = 'AppError'
    this.status = status
  }
}

export async function parseJsonBody(c: Context): Promise<Record<string, unknown>> {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    throw new AppError(400, 'Invalid JSON request body')
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new AppError(400, 'Request body must be a JSON object')
  }

  return raw as Record<string, unknown>
}

export function handleError(err: unknown, c: Context): Response {
  if (err instanceof AppError) {
    return c.json({ error: err.message }, err.status)
  }

  console.error('Unhandled API error:', err)
  return c.json({ error: 'Internal server error' }, 500)
}

export function handleNotFound(c: Context): Response {
  return c.json({ error: 'Not found' }, 404)
}
