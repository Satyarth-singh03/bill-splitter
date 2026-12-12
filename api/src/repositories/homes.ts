import { AppError } from '../errors'
import type { Home, Member, User } from '../types'
import { recordActivity } from './activity'

type HomeRow = {
  id: string
  name: string
  created_by_user_id: string | null
}

type MemberRow = {
  id: string
  home_id: string
  name: string
  user_id: string | null
  email: string | null
  role: 'admin' | 'member'
}

export async function createHome(
  db: D1Database,
  name: string,
  creator: User | null = null,
): Promise<Home> {
  const id = crypto.randomUUID()

  if (!creator) {
    await db
      .prepare('INSERT INTO homes (id, name, created_by_user_id) VALUES (?, ?, NULL)')
      .bind(id, name)
      .run()
    return { id, name }
  }

  const memberId = crypto.randomUUID()
  await db.batch([
    db
      .prepare('INSERT INTO homes (id, name, created_by_user_id) VALUES (?, ?, ?)')
      .bind(id, name, creator.id),
    db
      .prepare(
        'INSERT INTO members (id, home_id, name, position, user_id, role) VALUES (?, ?, ?, 0, ?, ?)',
      )
      .bind(memberId, id, creator.name, creator.id, 'admin'),
  ])

  await recordActivity(db, {
    homeId: id,
    actorUserId: creator.id,
    actorName: creator.name,
    action: 'home_created',
    summary: `${creator.name} created the home "${name}".`,
  })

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
      `SELECT DISTINCT h.id, h.name, h.created_at
       FROM homes h
       LEFT JOIN members m ON m.home_id = h.id AND m.user_id = ?
       WHERE h.created_by_user_id = ? OR m.user_id = ?
       ORDER BY h.created_at DESC, h.id ASC`,
    )
    .bind(userId, userId, userId)
    .all<{ id: string; name: string }>()
  return result.results.map((row) => ({ id: row.id, name: row.name }))
}

export async function listCreatedAndJoinedHomes(
  db: D1Database,
  userId: string,
): Promise<{ createdHomes: Home[]; memberHomes: Home[] }> {
  const result = await db
    .prepare(
      `SELECT
         h.id,
         h.name,
         h.created_by_user_id,
         h.created_at,
         (SELECT COUNT(*) FROM members m_all WHERE m_all.home_id = h.id) AS member_count,
         COALESCE(m.role, CASE WHEN h.created_by_user_id = ? THEN 'admin' ELSE 'member' END) AS user_role
       FROM homes h
       LEFT JOIN members m ON m.home_id = h.id AND m.user_id = ?
       WHERE h.created_by_user_id = ? OR m.user_id = ?
       ORDER BY h.created_at DESC, h.id ASC`,
    )
    .bind(userId, userId, userId, userId)
    .all<HomeRow & { member_count: number; user_role: 'admin' | 'member' }>()

  const createdHomes: Home[] = []
  const memberHomes: Home[] = []

  for (const row of result.results) {
    const home: Home = {
      id: row.id,
      name: row.name,
      memberCount: Number(row.member_count),
      role: row.user_role,
    }
    if (row.created_by_user_id === userId) {
      createdHomes.push(home)
    } else {
      memberHomes.push(home)
    }
  }

  return { createdHomes, memberHomes }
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

export async function assertHomeAccess(
  db: D1Database,
  home: Home & { createdByUserId: string | null },
  user: User | null,
): Promise<void> {
  if (home.createdByUserId === null) {
    return
  }
  if (!user) {
    throw new AppError(401, 'Please log in to continue')
  }
  if (home.createdByUserId === user.id) {
    return
  }

  const membership = await db
    .prepare('SELECT id FROM members WHERE home_id = ? AND user_id = ?')
    .bind(home.id, user.id)
    .first<{ id: string }>()

  if (!membership) {
    throw new AppError(403, "You don't have permission to perform this action")
  }
}

export async function assertHomeAdmin(
  db: D1Database,
  home: Home & { createdByUserId: string | null },
  user: User | null,
): Promise<void> {
  if (!user) {
    throw new AppError(401, 'Please log in to continue')
  }
  if (home.createdByUserId === user.id) {
    return
  }

  const membership = await db
    .prepare("SELECT id FROM members WHERE home_id = ? AND user_id = ? AND role = 'admin'")
    .bind(home.id, user.id)
    .first<{ id: string }>()

  if (!membership) {
    throw new AppError(403, 'Only the home administrator can perform this action')
  }
}

export async function listMembersByHome(db: D1Database, homeId: string): Promise<Member[]> {
  const result = await db
    .prepare(
      `SELECT m.id, m.home_id, m.name, m.user_id, u.email, m.role
       FROM members m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.home_id = ?
       ORDER BY m.position ASC`,
    )
    .bind(homeId)
    .all<MemberRow>()

  return result.results.map((row) => ({
    id: row.id,
    homeId: row.home_id,
    name: row.name,
    userId: row.user_id,
    email: row.email,
    role: row.role,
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
  await assertHomeAccess(db, home, user)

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
