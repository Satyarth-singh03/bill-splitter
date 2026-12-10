import { Hono } from 'hono'
import { getHomeBalances } from '../repositories/balances'

export const balancesRoutes = new Hono<{ Bindings: Env }>()

balancesRoutes.get('/api/homes/:homeId/balances', async (c) => {
  const homeId = c.req.param('homeId')
  const balances = await getHomeBalances(c.env.DB, homeId)
  return c.json({ balances }, 200)
})
