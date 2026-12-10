import { Hono } from 'hono'
import { AppError, parseJsonBody } from '../errors'
import {
  addMember,
  createHome,
  findHomeById,
  listHomes,
  listMembersByHome,
} from '../repositories/homes'
import { validateNonEmptyName } from '../validation'

export const homesRoutes = new Hono<{ Bindings: Env }>()

homesRoutes.get('/api/homes', async (c) => {
  const homes = await listHomes(c.env.DB)
  return c.json({ homes }, 200)
})

homesRoutes.post('/api/homes', async (c) => {
  const body = await parseJsonBody(c)
  const name = validateNonEmptyName(body.name, 'Home name')
  const home = await createHome(c.env.DB, name)
  return c.json(home, 201)
})

homesRoutes.get('/api/homes/:homeId', async (c) => {
  const homeId = c.req.param('homeId')
  const home = await findHomeById(c.env.DB, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  const members = await listMembersByHome(c.env.DB, homeId)
  return c.json({ ...home, members }, 200)
})

homesRoutes.post('/api/homes/:homeId/members', async (c) => {
  const homeId = c.req.param('homeId')
  const body = await parseJsonBody(c)
  const name = validateNonEmptyName(body.name, 'Member name')
  const member = await addMember(c.env.DB, homeId, name)
  return c.json(member, 201)
})
