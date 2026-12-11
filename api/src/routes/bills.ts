import { Hono } from 'hono'
import { AppError, parseJsonBody } from '../errors'
import { createBill, listBillsByHome } from '../repositories/bills'
import type { AppVariables } from '../types'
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

  const bill = await createBill(c.env.DB, homeId, title, totalCents, user, {
    description,
    category,
    expenseDate,
    paidByMemberId,
    participantMemberIds,
  })
  return c.json(bill, 201)
})
