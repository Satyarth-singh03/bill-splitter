export type MemberBalanceInput = {
  memberId: string
  name: string
}

export type BillBalanceInput = {
  paidByMemberId?: string | null
  totalCents: number
  shares: Array<{
    memberId: string
    amountCents: number
    paidAt: string | null
  }>
}

export type MemberNetBalance = {
  memberId: string
  name: string
  totalPaidCents: number
  totalShareCents: number
  unpaidOwedCents: number
  unpaidReceivableCents: number
  netCents: number
}

export type SettlementSuggestion = {
  fromMemberId: string
  fromName: string
  toMemberId: string
  toName: string
  amountCents: number
}

export function calculateNetBalances(
  members: MemberBalanceInput[],
  bills: BillBalanceInput[],
): MemberNetBalance[] {
  const byMember = new Map<string, MemberNetBalance>()
  for (const member of members) {
    byMember.set(member.memberId, {
      memberId: member.memberId,
      name: member.name,
      totalPaidCents: 0,
      totalShareCents: 0,
      unpaidOwedCents: 0,
      unpaidReceivableCents: 0,
      netCents: 0,
    })
  }

  for (const bill of bills) {
    if (bill.paidByMemberId) {
      const payer = byMember.get(bill.paidByMemberId)
      if (payer) {
        payer.totalPaidCents += bill.totalCents
      }
    }

    for (const share of bill.shares) {
      const participant = byMember.get(share.memberId)
      if (participant) {
        participant.totalShareCents += share.amountCents
      }

      if (share.paidAt === null && bill.paidByMemberId && share.memberId !== bill.paidByMemberId) {
        const debtor = byMember.get(share.memberId)
        const creditor = byMember.get(bill.paidByMemberId)
        if (debtor && creditor) {
          debtor.unpaidOwedCents += share.amountCents
          creditor.unpaidReceivableCents += share.amountCents
        }
      }
    }
  }

  return members.map((member) => {
    const entry = byMember.get(member.memberId)
    if (!entry) {
      return {
        memberId: member.memberId,
        name: member.name,
        totalPaidCents: 0,
        totalShareCents: 0,
        unpaidOwedCents: 0,
        unpaidReceivableCents: 0,
        netCents: 0,
      }
    }
    return {
      ...entry,
      netCents: entry.unpaidReceivableCents - entry.unpaidOwedCents,
    }
  })
}

export function computeSimplifiedSettlements(balances: MemberNetBalance[]): SettlementSuggestion[] {
  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, remaining: b.netCents }))
    .sort((a, b) => b.remaining - a.remaining)

  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, remaining: -b.netCents }))
    .sort((a, b) => b.remaining - a.remaining)

  const suggestions: SettlementSuggestion[] = []
  let i = 0
  let j = 0

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]
    const creditor = creditors[j]
    if (!debtor || !creditor) break

    const transfer = Math.min(debtor.remaining, creditor.remaining)
    if (transfer > 0) {
      suggestions.push({
        fromMemberId: debtor.memberId,
        fromName: debtor.name,
        toMemberId: creditor.memberId,
        toName: creditor.name,
        amountCents: transfer,
      })
    }

    debtor.remaining -= transfer
    creditor.remaining -= transfer

    if (debtor.remaining === 0) i++
    if (creditor.remaining === 0) j++
  }

  return suggestions
}
