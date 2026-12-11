import { Hono } from 'hono'
import { parseJsonBody } from '../errors'
import { createBill, listBillsByHome } from '../repositories/bills'
import type { AppVariables } from '../types'
import { validateNonEmptyName, validatePositiveWholeCents } from '../validation'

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
  const bill = await createBill(c.env.DB, homeId, title, totalCents, user)
  return c.json(bill, 201)
})
