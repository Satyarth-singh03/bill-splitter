import { Hono } from 'hono'
import { parseJsonBody } from '../errors'
import { createBill, listBillsByHome } from '../repositories/bills'
import { validateNonEmptyName, validatePositiveWholeCents } from '../validation'

export const billsRoutes = new Hono<{ Bindings: Env }>()

billsRoutes.get('/api/homes/:homeId/bills', async (c) => {
  const homeId = c.req.param('homeId')
  const bills = await listBillsByHome(c.env.DB, homeId)
  return c.json({ bills }, 200)
})

billsRoutes.post('/api/homes/:homeId/bills', async (c) => {
  const homeId = c.req.param('homeId')
  const body = await parseJsonBody(c)
  const title = validateNonEmptyName(body.title, 'Bill title')
  const totalCents = validatePositiveWholeCents(body.totalCents)
  const bill = await createBill(c.env.DB, homeId, title, totalCents)
  return c.json(bill, 201)
})
