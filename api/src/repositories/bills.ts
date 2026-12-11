import { splitBillCents } from '../domain/split'
import { AppError } from '../errors'
import type { Bill, Share, SplitMethod, User } from '../types'
import { assertHomeAccess, findHomeById, listMembersByHome } from './homes'

type BillRow = {
  id: string
  home_id: string
  title: string
  total_cents: number
  description: string | null
  category: string
  expense_date: string | null
  split_method: SplitMethod
  paid_by_member_id: string | null
  paid_by_name: string | null
  created_by_user_id: string | null
  created_by_name: string | null
  created_at: string
  updated_at: string | null
}

type ShareRow = {
  id: string
  bill_id: string
  member_id: string
  member_name: string
  amount_cents: number
  paid_at: string | null
  verified_by_user_id: string | null
  verified_by_name: string | null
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
  const creatorMember = user ? members.find((m) => m.userId === user.id) : undefined
  const paidByMemberId = creatorMember?.id ?? null
  const expenseDate = new Date().toISOString().slice(0, 10)
  const createdByUserId = user?.id ?? null

  const shares: Share[] = calculatedShares.map((share) => ({
    id: crypto.randomUUID(),
    memberId: share.memberId,
    amountCents: share.amountCents,
    paidAt: null,
  }))

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO bills (
           id, home_id, title, total_cents, category, expense_date, split_method, paid_by_member_id, created_by_user_id
         ) VALUES (?, ?, ?, ?, 'General', ?, 'equal', ?, ?)`,
      )
      .bind(billId, homeId, title, totalCents, expenseDate, paidByMemberId, createdByUserId),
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
      `SELECT
         b.id, b.home_id, b.title, b.total_cents, b.description, b.category,
         b.expense_date, b.split_method, b.paid_by_member_id,
         payer.name AS paid_by_name,
         b.created_by_user_id, creator.name AS created_by_name,
         b.created_at, b.updated_at
       FROM bills b
       LEFT JOIN members payer ON payer.id = b.paid_by_member_id
       LEFT JOIN users creator ON creator.id = b.created_by_user_id
       WHERE b.home_id = ?
       ORDER BY b.created_at DESC, b.id ASC`,
    )
    .bind(homeId)
    .all<BillRow>()

  if (billsResult.results.length === 0) {
    return []
  }

  const sharesResult = await db
    .prepare(
      `SELECT
         bs.id, bs.bill_id, bs.member_id, m.name AS member_name,
         bs.amount_cents, bs.paid_at, bs.verified_by_user_id,
         verifier.name AS verified_by_name
       FROM bill_shares bs
       INNER JOIN bills b ON b.id = bs.bill_id
       INNER JOIN members m ON m.id = bs.member_id
       LEFT JOIN users verifier ON verifier.id = bs.verified_by_user_id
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
      memberName: row.member_name,
      amountCents: row.amount_cents,
      paidAt: row.paid_at,
      verifiedByUserId: row.verified_by_user_id,
      verifiedByName: row.verified_by_name,
    })
    sharesByBill.set(row.bill_id, existing)
  }

  return billsResult.results.map((bill) => ({
    id: bill.id,
    homeId: bill.home_id,
    title: bill.title,
    totalCents: bill.total_cents,
    description: bill.description,
    category: bill.category,
    expenseDate: bill.expense_date ?? bill.created_at.slice(0, 10),
    splitMethod: bill.split_method,
    paidByMemberId: bill.paid_by_member_id,
    paidByName: bill.paid_by_name,
    createdByUserId: bill.created_by_user_id,
    createdByName: bill.created_by_name,
    createdAt: bill.created_at,
    updatedAt: bill.updated_at,
    shares: sharesByBill.get(bill.id) ?? [],
  }))
}
