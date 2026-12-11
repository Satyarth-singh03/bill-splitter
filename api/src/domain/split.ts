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

export function validateCustomShares(
  totalCents: number,
  customShares: CalculatedShare[],
  orderedHomeMemberIds: string[],
): CalculatedShare[] {
  if (customShares.length === 0) {
    throw new Error('Select at least one member for a custom split')
  }

  const validSet = new Set(orderedHomeMemberIds)
  const byMember = new Map<string, number>()

  for (const share of customShares) {
    if (!validSet.has(share.memberId)) {
      throw new Error('All split participants must belong to this home')
    }
    if (byMember.has(share.memberId)) {
      throw new Error('Duplicate member in custom split')
    }
    if (!Number.isSafeInteger(share.amountCents) || share.amountCents < 0) {
      throw new Error('Custom share amounts must be non-negative whole numbers')
    }
    byMember.set(share.memberId, share.amountCents)
  }

  const sum = Array.from(byMember.values()).reduce((acc, amt) => acc + amt, 0)
  if (sum !== totalCents) {
    throw new Error('Custom shares must add up exactly to the total amount')
  }

  // Return in canonical home member insertion order
  return orderedHomeMemberIds
    .filter((id) => byMember.has(id))
    .map((memberId) => ({
      memberId,
      amountCents: byMember.get(memberId) ?? 0,
    }))
}
