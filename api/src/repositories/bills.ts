import { splitBillCents, validateCustomShares } from '../domain/split'
import { AppError } from '../errors'
import type { Bill, Share, SplitMethod, User } from '../types'
import { recordActivity } from './activity'
import { assertHomeAccess, assertHomeAdmin, findHomeById, listMembersByHome } from './homes'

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

export type CreateBillOptions = {
  description?: string | null
  category?: string
  expenseDate?: string
  paidByMemberId?: string | null
  participantMemberIds?: string[]
  splitMethod?: SplitMethod
  customShares?: Array<{ memberId: string; amountCents: number }>
}

export async function createBill(
  db: D1Database,
  homeId: string,
  title: string,
  totalCents: number,
  user: User | null = null,
  options: CreateBillOptions = {},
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

  const memberById = new Map(members.map((m) => [m.id, m]))

  let paidByMemberId: string | null = null
  if (options.paidByMemberId !== undefined && options.paidByMemberId !== null) {
    if (!memberById.has(options.paidByMemberId)) {
      throw new AppError(422, 'Selected payer must belong to this home')
    }
    paidByMemberId = options.paidByMemberId
  } else if (user) {
    paidByMemberId = members.find((m) => m.userId === user.id)?.id ?? null
  }

  let participantIds: string[]
  if (options.participantMemberIds !== undefined) {
    if (options.participantMemberIds.length === 0) {
      throw new AppError(422, 'Select at least one member to split the expense')
    }
    const requestedSet = new Set(options.participantMemberIds)
    for (const id of requestedSet) {
      if (!memberById.has(id)) {
        throw new AppError(422, 'All split participants must belong to this home')
      }
    }
    // Preserve canonical home member insertion order
    participantIds = members.filter((m) => requestedSet.has(m.id)).map((m) => m.id)
  } else {
    participantIds = members.map((m) => m.id)
  }

  const splitMethod: SplitMethod = options.splitMethod ?? 'equal'
  let calculatedShares: Array<{ memberId: string; amountCents: number }>

  if (splitMethod === 'custom') {
    if (!options.customShares) {
      throw new AppError(422, 'customShares is required when splitMethod is custom')
    }
    try {
      calculatedShares = validateCustomShares(
        totalCents,
        options.customShares,
        members.map((m) => m.id),
      )
    } catch (err) {
      throw new AppError(422, err instanceof Error ? err.message : 'Invalid custom shares')
    }
  } else {
    calculatedShares = splitBillCents(totalCents, participantIds)
  }

  const billId = crypto.randomUUID()
  const nowIso = new Date().toISOString()
  const expenseDate = options.expenseDate ?? nowIso.slice(0, 10)
  const category = options.category ?? 'General'
  const description = options.description ?? null
  const createdByUserId = user?.id ?? null

  const shares: Share[] = calculatedShares.map((share) => {
    const shareId = crypto.randomUUID()
    const isSelfPaidByPayer = paidByMemberId !== null && share.memberId === paidByMemberId
    return {
      id: shareId,
      memberId: share.memberId,
      amountCents: share.amountCents,
      paidAt: isSelfPaidByPayer ? nowIso : null,
    }
  })

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO bills (
           id, home_id, title, total_cents, description, category, expense_date,
           split_method, paid_by_member_id, created_by_user_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        billId,
        homeId,
        title,
        totalCents,
        description,
        category,
        expenseDate,
        splitMethod,
        paidByMemberId,
        createdByUserId,
      ),
    ...shares.map((share) =>
      db
        .prepare(
          `INSERT INTO bill_shares (
             id, bill_id, member_id, amount_cents, paid_at, idempotency_key, verified_by_user_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          share.id,
          billId,
          share.memberId,
          share.amountCents,
          share.paidAt,
          share.paidAt ? `self-paid:${share.id}` : null,
          share.paidAt ? createdByUserId : null,
        ),
    ),
  ]

  await db.batch(statements)

  if (user) {
    await recordActivity(db, {
      homeId,
      actorUserId: user.id,
      actorName: user.name,
      action: 'expense_created',
      summary: `${user.name} added expense "${title}".`,
    })
  }

  return {
    id: billId,
    homeId,
    title,
    totalCents,
    description,
    category,
    expenseDate,
    splitMethod,
    paidByMemberId,
    createdByUserId,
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

export async function updateBillMetadata(
  db: D1Database,
  homeId: string,
  billId: string,
  user: User,
  updates: {
    title: string
    description: string | null
    category: string
    expenseDate: string
  },
): Promise<Bill> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAccess(db, home, user)

  const billRow = await db
    .prepare('SELECT id, home_id, created_by_user_id FROM bills WHERE id = ? AND home_id = ?')
    .bind(billId, homeId)
    .first<{ id: string; home_id: string; created_by_user_id: string | null }>()

  if (!billRow) {
    throw new AppError(404, 'Bill not found')
  }

  if (billRow.created_by_user_id !== user.id) {
    try {
      await assertHomeAdmin(db, home, user)
    } catch {
      throw new AppError(403, 'Only the expense creator or home admin can edit this expense')
    }
  }

  const nowIso = new Date().toISOString()
  await db
    .prepare(
      `UPDATE bills
       SET title = ?, description = ?, category = ?, expense_date = ?, updated_at = ?
       WHERE id = ? AND home_id = ?`,
    )
    .bind(
      updates.title,
      updates.description,
      updates.category,
      updates.expenseDate,
      nowIso,
      billId,
      homeId,
    )
    .run()

  const bills = await listBillsByHome(db, homeId, user)
  const updated = bills.find((b) => b.id === billId)
  if (!updated) {
    throw new AppError(404, 'Bill not found')
  }

  await recordActivity(db, {
    homeId,
    actorUserId: user.id,
    actorName: user.name,
    action: 'expense_updated',
    summary: `${user.name} updated expense "${updates.title}".`,
  })

  return updated
}
