import { Hono } from 'hono'
import { getHomeBalances, getHomeSettlementSummary } from '../repositories/balances'
import type { AppVariables } from '../types'

export const balancesRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

balancesRoutes.get('/api/homes/:homeId/balances', async (c) => {
  const user = c.get('user')
  const homeId = c.req.param('homeId')
  const balances = await getHomeBalances(c.env.DB, homeId, user)
  return c.json({ balances }, 200)
})

balancesRoutes.get('/api/homes/:homeId/settlements', async (c) => {
  const user = c.get('user')
  const homeId = c.req.param('homeId')
  const summary = await getHomeSettlementSummary(c.env.DB, homeId, user)
  return c.json(summary, 200)
})
