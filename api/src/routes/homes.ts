import { Hono } from 'hono'
import { AppError, parseJsonBody } from '../errors'
import {
  addMember,
  assertHomeAccess,
  createHome,
  findHomeById,
  listHomes,
  listHomesForUser,
  listMembersByHome,
} from '../repositories/homes'
import type { AppVariables } from '../types'
import { validateNonEmptyName } from '../validation'

export const homesRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

homesRoutes.get('/api/homes', async (c) => {
  const user = c.get('user')
  const homes = user ? await listHomesForUser(c.env.DB, user.id) : await listHomes(c.env.DB)
  return c.json({ homes }, 200)
})

homesRoutes.post('/api/homes', async (c) => {
  const user = c.get('user')
  const body = await parseJsonBody(c)
  const name = validateNonEmptyName(body.name, 'Home name')
  const home = await createHome(c.env.DB, name, user)
  return c.json(home, 201)
})

homesRoutes.get('/api/homes/:homeId', async (c) => {
  const user = c.get('user')
  const homeId = c.req.param('homeId')
  const home = await findHomeById(c.env.DB, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAccess(c.env.DB, home, user)
  const members = await listMembersByHome(c.env.DB, homeId)
  return c.json({ id: home.id, name: home.name, members }, 200)
})

homesRoutes.post('/api/homes/:homeId/members', async (c) => {
  const user = c.get('user')
  const homeId = c.req.param('homeId')
  const body = await parseJsonBody(c)
  const name = validateNonEmptyName(body.name, 'Member name')
  const member = await addMember(c.env.DB, homeId, name, user)
  return c.json(member, 201)
})
