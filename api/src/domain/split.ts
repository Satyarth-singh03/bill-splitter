export type CalculatedShare = {
  memberId: string
  amountCents: number
}

/**
 * Splits a positive integer total in cents across members in insertion order.
 * Any remainder cents are distributed 1 cent at a time to the earliest members.
 */
export function splitBillCents(totalCents: number, memberIds: string[]): CalculatedShare[] {
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) {
    throw new Error('totalCents must be a positive safe integer')
  }
  if (memberIds.length === 0) {
    throw new Error('Cannot split a bill across zero members')
  }

  const count = memberIds.length
  const baseShare = Math.floor(totalCents / count)
  const remainder = totalCents % count

  return memberIds.map((memberId, index) => ({
    memberId,
    amountCents: index < remainder ? baseShare + 1 : baseShare,
  }))
}
