import { describe, expect, it } from 'vitest'
import { splitBillCents } from '../src/domain/split'

describe('splitBillCents', () => {
  it('allocates 1 cent bill across multiple members without negative amounts', () => {
    const shares = splitBillCents(1, ['m1', 'm2', 'm3'])
    expect(shares).toEqual([
      { memberId: 'm1', amountCents: 1 },
      { memberId: 'm2', amountCents: 0 },
      { memberId: 'm3', amountCents: 0 },
    ])
  })

  it('distributes remainder cents in exact member order', () => {
    const shares = splitBillCents(1002, ['m1', 'm2', 'm3', 'm4'])
    expect(shares).toEqual([
      { memberId: 'm1', amountCents: 251 },
      { memberId: 'm2', amountCents: 251 },
      { memberId: 'm3', amountCents: 250 },
      { memberId: 'm4', amountCents: 250 },
    ])
  })
})
