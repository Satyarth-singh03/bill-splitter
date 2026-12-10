import { AppError } from '../errors'
import type { Home, Member } from '../types'

type HomeRow = {
  id: string
  name: string
}

type MemberRow = {
  id: string
  home_id: string
  name: string
}

export async function createHome(db: D1Database, name: string): Promise<Home> {
  const id = crypto.randomUUID()
  await db.prepare('INSERT INTO homes (id, name) VALUES (?, ?)').bind(id, name).run()
  return { id, name }
}

export async function listHomes(db: D1Database): Promise<Home[]> {
  const result = await db
    .prepare('SELECT id, name FROM homes ORDER BY created_at DESC, id ASC')
    .all<HomeRow>()
  return result.results.map((row) => ({ id: row.id, name: row.name }))
}

export async function findHomeById(db: D1Database, homeId: string): Promise<Home | null> {
  const row = await db
    .prepare('SELECT id, name FROM homes WHERE id = ?')
    .bind(homeId)
    .first<HomeRow>()
  if (!row) return null
  return { id: row.id, name: row.name }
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

export async function addMember(db: D1Database, homeId: string, name: string): Promise<Member> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }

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
