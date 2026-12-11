import { splitBillCents } from '../domain/split'
import { AppError } from '../errors'
import type { Bill, Share, User } from '../types'
import { assertHomeAccess, findHomeById, listMembersByHome } from './homes'

type BillRow = {
  id: string
  home_id: string
  title: string
  total_cents: number
}

type ShareRow = {
  id: string
  bill_id: string
  member_id: string
  amount_cents: number
  paid_at: string | null
}

export async function createBill(
  db: D1Database,
  homeId: string,
  title: string,
  totalCents: number,
  user: User | null = null,
): Promise<Bill> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAccess(db, home, user)

  const members = await listMembersByHome(db, homeId)
  if (members.length === 0) {
    throw new AppError(422, 'Home must have at least one member before adding a bill')
  }

  const calculatedShares = splitBillCents(
    totalCents,
    members.map((member) => member.id),
  )

  const billId = crypto.randomUUID()
  const shares: Share[] = calculatedShares.map((share) => ({
    id: crypto.randomUUID(),
    memberId: share.memberId,
    amountCents: share.amountCents,
    paidAt: null,
  }))

  const statements: D1PreparedStatement[] = [
    db
      .prepare('INSERT INTO bills (id, home_id, title, total_cents) VALUES (?, ?, ?, ?)')
      .bind(billId, homeId, title, totalCents),
    ...shares.map((share) =>
      db
        .prepare(
          'INSERT INTO bill_shares (id, bill_id, member_id, amount_cents) VALUES (?, ?, ?, ?)',
        )
        .bind(share.id, billId, share.memberId, share.amountCents),
    ),
  ]

  await db.batch(statements)

  return {
    id: billId,
    homeId,
    title,
    totalCents,
    shares,
  }
}

export async function listBillsByHome(
  db: D1Database,
  homeId: string,
  user: User | null = null,
): Promise<Bill[]> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAccess(db, home, user)

  const billsResult = await db
    .prepare(
      'SELECT id, home_id, title, total_cents FROM bills WHERE home_id = ? ORDER BY created_at DESC, id ASC',
    )
    .bind(homeId)
    .all<BillRow>()

  if (billsResult.results.length === 0) {
    return []
  }

  const sharesResult = await db
    .prepare(
      `SELECT bs.id, bs.bill_id, bs.member_id, bs.amount_cents, bs.paid_at
       FROM bill_shares bs
       INNER JOIN bills b ON b.id = bs.bill_id
       INNER JOIN members m ON m.id = bs.member_id
       WHERE b.home_id = ?
       ORDER BY m.position ASC`,
    )
    .bind(homeId)
    .all<ShareRow>()

  const sharesByBill = new Map<string, Share[]>()
  for (const row of sharesResult.results) {
    const existing = sharesByBill.get(row.bill_id) ?? []
    existing.push({
      id: row.id,
      memberId: row.member_id,
      amountCents: row.amount_cents,
      paidAt: row.paid_at,
    })
    sharesByBill.set(row.bill_id, existing)
  }

  return billsResult.results.map((bill) => ({
    id: bill.id,
    homeId: bill.home_id,
    title: bill.title,
    totalCents: bill.total_cents,
    shares: sharesByBill.get(bill.id) ?? [],
  }))
}
