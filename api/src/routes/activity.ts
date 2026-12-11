import { Hono } from 'hono'
import { requireUser } from '../auth/middleware'
import { listActivityForHome } from '../repositories/activity'
import type { AppVariables } from '../types'

export const activityRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

activityRoutes.get('/api/homes/:homeId/activity', async (c) => {
  const user = requireUser(c)
  const homeId = c.req.param('homeId')
  const activity = await listActivityForHome(c.env.DB, homeId, user)
  return c.json({ activity }, 200)
})
