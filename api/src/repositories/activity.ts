import { AppError } from '../errors'
import type { ActivityLog, User } from '../types'
import { assertHomeAccess, findHomeById } from './homes'

type ActivityRow = {
  id: string
  home_id: string
  actor_user_id: string | null
  actor_name: string
  action: string
  summary: string
  created_at: string
}

export async function recordActivity(
  db: D1Database,
  input: {
    homeId: string
    actorUserId: string | null
    actorName: string
    action: string
    summary: string
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO activity_logs (id, home_id, actor_user_id, actor_name, action, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      input.homeId,
      input.actorUserId,
      input.actorName,
      input.action,
      input.summary,
      new Date().toISOString(),
    )
    .run()
}

export async function listActivityForHome(
  db: D1Database,
  homeId: string,
  user: User,
): Promise<ActivityLog[]> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAccess(db, home, user)

  const result = await db
    .prepare(
      `SELECT id, home_id, actor_user_id, actor_name, action, summary, created_at
       FROM activity_logs
       WHERE home_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
    )
    .bind(homeId)
    .all<ActivityRow>()

  return result.results.map((row) => ({
    id: row.id,
    homeId: row.home_id,
    actorUserId: row.actor_user_id,
    actorName: row.actor_name,
    action: row.action,
    summary: row.summary,
    createdAt: row.created_at,
  }))
}
