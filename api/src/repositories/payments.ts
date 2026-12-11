import { AppError } from '../errors'
import type { Share, User } from '../types'
import { recordActivity } from './activity'
import { assertHomeAccess, assertHomeAdmin, findHomeById } from './homes'

type PaidShareRow = {
  id: string
  member_id: string
  amount_cents: number
  paid_at: string | null
  idempotency_key: string | null
  verified_by_user_id: string | null
  verified_by_name: string | null
}

type BillContextRow = {
  id: string
  home_id: string
  title: string
  created_by_user_id: string | null
}

function toShare(row: PaidShareRow): Share {
  const share: Share = {
    id: row.id,
    memberId: row.member_id,
    amountCents: row.amount_cents,
    paidAt: row.paid_at,
  }
  if (row.verified_by_user_id) {
    share.verifiedByUserId = row.verified_by_user_id
    share.verifiedByName = row.verified_by_name
  }
  return share
}

/**
 * Atomically marks a bill share as paid using a conditional SQL UPDATE.
 * For authenticated multi-user homes, only the expense creator (or home admin if
 * the creator left the home) is authorized to verify a payment.
 */
export async function payShare(
  db: D1Database,
  billId: string,
  shareId: string,
  idempotencyKey: string,
  user: User | null = null,
): Promise<Share> {
  const bill = await db
    .prepare('SELECT id, home_id, title, created_by_user_id FROM bills WHERE id = ?')
    .bind(billId)
    .first<BillContextRow>()

  if (!bill) {
    throw new AppError(404, 'Bill or share not found')
  }

  const home = await findHomeById(db, bill.home_id)
  if (!home) {
    throw new AppError(404, 'Bill or share not found')
  }

  const isAuthenticatedHome = home.createdByUserId !== null || bill.created_by_user_id !== null
  if (isAuthenticatedHome) {
    if (!user) {
      throw new AppError(401, 'Please log in to continue')
    }
    await assertHomeAccess(db, home, user)

    if (bill.created_by_user_id !== user.id) {
      const creatorStillMember = bill.created_by_user_id
        ? await db
            .prepare('SELECT id FROM members WHERE home_id = ? AND user_id = ?')
            .bind(home.id, bill.created_by_user_id)
            .first<{ id: string }>()
        : null

      if (creatorStillMember) {
        throw new AppError(403, 'Only the person who added this expense can verify payments')
      }

      // Admin recovery if the expense creator is no longer a member of the home
      await assertHomeAdmin(db, home, user)
    }
  }

  const paidAt = new Date().toISOString()
  const verifierUserId = isAuthenticatedHome && user ? user.id : null

  const updateResult = await db
    .prepare(
      `UPDATE bill_shares
       SET paid_at = ?, idempotency_key = ?, verified_by_user_id = ?
       WHERE id = ? AND bill_id = ? AND paid_at IS NULL`,
    )
    .bind(paidAt, idempotencyKey, verifierUserId, shareId, billId)
    .run()

  const existing = await db
    .prepare(
      `SELECT
         bs.id, bs.member_id, bs.amount_cents, bs.paid_at, bs.idempotency_key,
         bs.verified_by_user_id, u.name AS verified_by_name
       FROM bill_shares bs
       LEFT JOIN users u ON u.id = bs.verified_by_user_id
       WHERE bs.id = ? AND bs.bill_id = ?`,
    )
    .bind(shareId, billId)
    .first<PaidShareRow>()

  if (!existing) {
    throw new AppError(404, 'Bill or share not found')
  }

  if (updateResult.meta.changes === 1) {
    if (isAuthenticatedHome && user) {
      const memberRow = await db
        .prepare('SELECT name FROM members WHERE id = ?')
        .bind(existing.member_id)
        .first<{ name: string }>()

      await recordActivity(db, {
        homeId: home.id,
        actorUserId: user.id,
        actorName: user.name,
        action: 'payment_verified',
        summary: `${user.name} verified ${memberRow?.name ?? 'member'}'s payment for "${bill.title}".`,
      })
    }
    return toShare(existing)
  }

  if (existing.idempotency_key === idempotencyKey) {
    return toShare(existing)
  }

  throw new AppError(409, 'Share has already been paid with a different Idempotency-Key')
}
