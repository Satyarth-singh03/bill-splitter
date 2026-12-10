import { AppError } from '../errors'
import type { Share } from '../types'

type PaidShareRow = {
  id: string
  member_id: string
  amount_cents: number
  paid_at: string | null
  idempotency_key: string | null
}

function toShare(row: PaidShareRow): Share {
  return {
    id: row.id,
    memberId: row.member_id,
    amountCents: row.amount_cents,
    paidAt: row.paid_at,
  }
}

/**
 * Atomically marks a bill share as paid using a conditional SQL UPDATE.
 * - If paid_at IS NULL, exactly one caller succeeds (changes === 1).
 * - If already paid, replays with the same Idempotency-Key return 200 with the stored paidAt,
 *   while different keys return 409 Conflict.
 */
export async function payShare(
  db: D1Database,
  billId: string,
  shareId: string,
  idempotencyKey: string,
): Promise<Share> {
  const paidAt = new Date().toISOString()

  const updateResult = await db
    .prepare(
      `UPDATE bill_shares
       SET paid_at = ?, idempotency_key = ?
       WHERE id = ? AND bill_id = ? AND paid_at IS NULL`,
    )
    .bind(paidAt, idempotencyKey, shareId, billId)
    .run()

  const existing = await db
    .prepare(
      `SELECT id, member_id, amount_cents, paid_at, idempotency_key
       FROM bill_shares
       WHERE id = ? AND bill_id = ?`,
    )
    .bind(shareId, billId)
    .first<PaidShareRow>()

  if (!existing) {
    throw new AppError(404, 'Bill or share not found')
  }

  if (updateResult.meta.changes === 1) {
    return toShare(existing)
  }

  if (existing.idempotency_key === idempotencyKey) {
    return toShare(existing)
  }

  throw new AppError(409, 'Share has already been paid with a different Idempotency-Key')
}
