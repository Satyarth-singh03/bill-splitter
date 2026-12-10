import { Hono } from 'hono'
import { AppError } from '../errors'
import { payShare } from '../repositories/payments'

export const paymentsRoutes = new Hono<{ Bindings: Env }>()

paymentsRoutes.post('/api/bills/:billId/shares/:shareId/pay', async (c) => {
  const rawKey = c.req.header('Idempotency-Key')
  const idempotencyKey = rawKey?.trim() ?? ''
  if (idempotencyKey.length === 0) {
    throw new AppError(400, 'Idempotency-Key header is required')
  }

  const billId = c.req.param('billId')
  const shareId = c.req.param('shareId')

  const share = await payShare(c.env.DB, billId, shareId, idempotencyKey)
  return c.json(share, 200)
})
