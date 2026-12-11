import {
  calculateNetBalances,
  computeSimplifiedSettlements,
  type MemberNetBalance,
  type SettlementSuggestion,
} from '../domain/settlements'
import { AppError } from '../errors'
import type { Balance, User } from '../types'
import { listBillsByHome } from './bills'
import { assertHomeAccess, findHomeById, listHomesForUser, listMembersByHome } from './homes'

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

export async function getHomeSettlementSummary(
  db: D1Database,
  homeId: string,
  user: User | null = null,
): Promise<{ netBalances: MemberNetBalance[]; settlements: SettlementSuggestion[] }> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAccess(db, home, user)

  const [members, bills] = await Promise.all([
    listMembersByHome(db, homeId),
    listBillsByHome(db, homeId, user),
  ])

  const netBalances = calculateNetBalances(
    members.map((m) => ({ memberId: m.id, name: m.name })),
    bills,
  )
  const settlements = computeSimplifiedSettlements(netBalances)

  return { netBalances, settlements }
}

export async function getUserDashboardTotals(
  db: D1Database,
  user: User,
): Promise<{ totalOutstandingPaise: number; netBalancePaise: number }> {
  const homes = await listHomesForUser(db, user.id)
  let totalOutstandingPaise = 0
  let netBalancePaise = 0

  for (const home of homes) {
    const [members, bills] = await Promise.all([
      listMembersByHome(db, home.id),
      listBillsByHome(db, home.id, user),
    ])
    const myMember = members.find((m) => m.userId === user.id)
    if (!myMember) continue

    const netBalances = calculateNetBalances(
      members.map((m) => ({ memberId: m.id, name: m.name })),
      bills,
    )
    const mine = netBalances.find((b) => b.memberId === myMember.id)
    if (mine) {
      totalOutstandingPaise += mine.unpaidOwedCents
      netBalancePaise += mine.netCents
    }
  }

  return { totalOutstandingPaise, netBalancePaise }
}
