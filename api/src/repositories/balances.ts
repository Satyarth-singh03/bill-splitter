import { AppError } from '../errors'
import type { Balance, User } from '../types'
import { assertHomeAccess, findHomeById } from './homes'

type BalanceRow = {
  member_id: string
  name: string
  outstanding_cents: number
}

export async function getHomeBalances(
  db: D1Database,
  homeId: string,
  user: User | null = null,
): Promise<Balance[]> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAccess(db, home, user)

  const result = await db
    .prepare(
      `SELECT
         m.id AS member_id,
         m.name AS name,
         COALESCE(SUM(CASE WHEN bs.paid_at IS NULL THEN bs.amount_cents ELSE 0 END), 0) AS outstanding_cents
       FROM members m
       LEFT JOIN bill_shares bs ON bs.member_id = m.id
       WHERE m.home_id = ?
       GROUP BY m.id, m.name, m.position
       ORDER BY m.position ASC`,
    )
    .bind(homeId)
    .all<BalanceRow>()

  return result.results.map((row) => ({
    memberId: row.member_id,
    name: row.name,
    outstandingCents: Number(row.outstanding_cents),
  }))
}
