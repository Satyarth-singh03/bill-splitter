import { Hono } from 'hono'
import { requireUser } from '../auth/middleware'
import { AppError, parseJsonBody } from '../errors'
import { createBill, listBillsByHome, updateBillMetadata } from '../repositories/bills'
import type { AppVariables, SplitMethod } from '../types'
import {
  validateNonEmptyName,
  validateOptionalDate,
  validateOptionalText,
  validatePositiveWholeCents,
} from '../validation'

export const billsRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

billsRoutes.get('/api/homes/:homeId/bills', async (c) => {
  const user = c.get('user')
  const homeId = c.req.param('homeId')
  const bills = await listBillsByHome(c.env.DB, homeId, user)
  return c.json({ bills }, 200)
})

billsRoutes.post('/api/homes/:homeId/bills', async (c) => {
  const user = c.get('user')
  const homeId = c.req.param('homeId')
  const body = await parseJsonBody(c)
  const title = validateNonEmptyName(body.title, 'Bill title')
  const totalCents = validatePositiveWholeCents(body.totalCents)
  const description = validateOptionalText(body.description, 'Description', 500)
  const category = validateOptionalText(body.category, 'Category', 50) ?? 'General'
  const expenseDate = validateOptionalDate(body.expenseDate)

  let paidByMemberId: string | null | undefined
  if (body.paidByMemberId !== undefined && body.paidByMemberId !== null) {
    if (typeof body.paidByMemberId !== 'string') {
      throw new AppError(400, 'paidByMemberId must be a string')
    }
    paidByMemberId = body.paidByMemberId
  }

  let participantMemberIds: string[] | undefined
  if (body.participantMemberIds !== undefined) {
    if (
      !Array.isArray(body.participantMemberIds) ||
      body.participantMemberIds.some((id) => typeof id !== 'string')
    ) {
      throw new AppError(400, 'participantMemberIds must be an array of member IDs')
    }
    participantMemberIds = body.participantMemberIds
  }

  let splitMethod: SplitMethod = 'equal'
  if (body.splitMethod !== undefined) {
    if (body.splitMethod !== 'equal' && body.splitMethod !== 'custom') {
      throw new AppError(400, "splitMethod must be 'equal' or 'custom'")
    }
    splitMethod = body.splitMethod
  }

  let customShares: Array<{ memberId: string; amountCents: number }> | undefined
  if (body.customShares !== undefined) {
    if (!Array.isArray(body.customShares)) {
      throw new AppError(400, 'customShares must be an array')
    }
    customShares = body.customShares.map((item) => {
      if (typeof item !== 'object' || item === null) {
        throw new AppError(422, 'Each custom share must be an object')
      }
      const entry = item as Record<string, unknown>
      if (typeof entry.memberId !== 'string' || typeof entry.amountCents !== 'number') {
        throw new AppError(422, 'Each custom share must include memberId and numeric amountCents')
      }
      return { memberId: entry.memberId, amountCents: entry.amountCents }
    })
  }

  const bill = await createBill(c.env.DB, homeId, title, totalCents, user, {
    description,
    category,
    expenseDate,
    paidByMemberId,
    participantMemberIds,
    splitMethod,
    customShares,
  })
  return c.json(bill, 201)
})

billsRoutes.patch('/api/homes/:homeId/bills/:billId', async (c) => {
  const user = requireUser(c)
  const homeId = c.req.param('homeId')
  const billId = c.req.param('billId')
  const body = await parseJsonBody(c)

  const title = validateNonEmptyName(body.title, 'Bill title')
  const description = validateOptionalText(body.description, 'Description', 500)
  const category = validateOptionalText(body.category, 'Category', 50) ?? 'General'
  const expenseDate = validateOptionalDate(body.expenseDate)

  const updated = await updateBillMetadata(c.env.DB, homeId, billId, user, {
    title,
    description,
    category,
    expenseDate,
  })
  return c.json(updated, 200)
})
