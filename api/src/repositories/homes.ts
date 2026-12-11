import { AppError } from '../errors'
import type { Home, Member, User } from '../types'

type HomeRow = {
  id: string
  name: string
  created_by_user_id: string | null
}

type MemberRow = {
  id: string
  home_id: string
  name: string
}

export async function createHome(
  db: D1Database,
  name: string,
  createdByUserId: string | null = null,
): Promise<Home> {
  const id = crypto.randomUUID()
  await db
    .prepare('INSERT INTO homes (id, name, created_by_user_id) VALUES (?, ?, ?)')
    .bind(id, name, createdByUserId)
    .run()
  return { id, name }
}

export async function listHomes(db: D1Database): Promise<Home[]> {
  const result = await db
    .prepare(
      'SELECT id, name FROM homes WHERE created_by_user_id IS NULL ORDER BY created_at DESC, id ASC',
    )
    .all<{ id: string; name: string }>()
  return result.results.map((row) => ({ id: row.id, name: row.name }))
}

export async function listHomesForUser(db: D1Database, userId: string): Promise<Home[]> {
  const result = await db
    .prepare(
      'SELECT id, name FROM homes WHERE created_by_user_id = ? ORDER BY created_at DESC, id ASC',
    )
    .bind(userId)
    .all<{ id: string; name: string }>()
  return result.results.map((row) => ({ id: row.id, name: row.name }))
}

export async function findHomeById(
  db: D1Database,
  homeId: string,
): Promise<(Home & { createdByUserId: string | null }) | null> {
  const row = await db
    .prepare('SELECT id, name, created_by_user_id FROM homes WHERE id = ?')
    .bind(homeId)
    .first<HomeRow>()
  if (!row) return null
  return { id: row.id, name: row.name, createdByUserId: row.created_by_user_id }
}

export function assertHomeAccess(
  home: Home & { createdByUserId: string | null },
  user: User | null,
): void {
  if (home.createdByUserId === null) {
    return
  }
  if (!user) {
    throw new AppError(401, 'Please log in to continue')
  }
  if (home.createdByUserId !== user.id) {
    throw new AppError(403, "You don't have permission to perform this action")
  }
}

export async function listMembersByHome(db: D1Database, homeId: string): Promise<Member[]> {
  const result = await db
    .prepare('SELECT id, home_id, name FROM members WHERE home_id = ? ORDER BY position ASC')
    .bind(homeId)
    .all<MemberRow>()

  return result.results.map((row) => ({
    id: row.id,
    homeId: row.home_id,
    name: row.name,
  }))
}

export async function addMember(
  db: D1Database,
  homeId: string,
  name: string,
  user: User | null = null,
): Promise<Member> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  assertHomeAccess(home, user)

  const id = crypto.randomUUID()
  const maxAttempts = 5

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      await db
        .prepare(
          `INSERT INTO members (id, home_id, name, position)
           SELECT ?, ?, ?, COALESCE(MAX(position), -1) + 1
           FROM members
           WHERE home_id = ?`,
        )
        .bind(id, homeId, name, homeId)
        .run()

      return { id, homeId, name }
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      const isPositionConflict = message.includes('UNIQUE constraint failed')
      if (!isPositionConflict || attempt === maxAttempts - 1) {
        throw err
      }
    }
  }

  throw new AppError(500, 'Failed to add member')
}
