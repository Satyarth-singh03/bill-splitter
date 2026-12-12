import { Hono } from 'hono'
import { requireUser } from '../auth/middleware'
import { AppError, parseJsonBody } from '../errors'
import {
  cancelInvitation,
  createHomeInvitation,
  listInvitationsForHome,
  listInvitationsForUser,
  listNotificationsForUser,
  markNotificationRead,
  respondToInvitation,
} from '../repositories/invitations'
import type { AppVariables } from '../types'
import { validateEmail, validateOptionalText } from '../validation'

export const invitationsRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>()

invitationsRoutes.get('/api/homes/:homeId/invitations', async (c) => {
  const user = requireUser(c)
  const homeId = c.req.param('homeId')
  const invitations = await listInvitationsForHome(c.env.DB, homeId, user)
  return c.json({ invitations }, 200)
})

invitationsRoutes.post('/api/homes/:homeId/invitations', async (c) => {
  const user = requireUser(c)
  const homeId = c.req.param('homeId')
  const body = await parseJsonBody(c)
  const email = validateEmail(body.email)
  const message = validateOptionalText(body.message, 'Invitation message', 250)
  const invitation = await createHomeInvitation(c.env.DB, homeId, user, email, message)
  return c.json({ invitation }, 201)
})

invitationsRoutes.post('/api/homes/:homeId/invitations/:invitationId/cancel', async (c) => {
  const user = requireUser(c)
  const homeId = c.req.param('homeId')
  const invitationId = c.req.param('invitationId')
  await cancelInvitation(c.env.DB, homeId, invitationId, user)
  return c.json({ ok: true }, 200)
})

invitationsRoutes.get('/api/invitations', async (c) => {
  const user = requireUser(c)
  const invitations = await listInvitationsForUser(c.env.DB, user.id)
  return c.json({ invitations }, 200)
})

invitationsRoutes.post('/api/invitations/:invitationId/respond', async (c) => {
  const user = requireUser(c)
  const invitationId = c.req.param('invitationId')
  const body = await parseJsonBody(c)

  if (body.action !== 'accept' && body.action !== 'reject') {
    throw new AppError(400, "Action must be 'accept' or 'reject'")
  }

  const invitation = await respondToInvitation(c.env.DB, invitationId, user, body.action)
  return c.json({ invitation }, 200)
})

invitationsRoutes.get('/api/notifications', async (c) => {
  const user = requireUser(c)
  const notifications = await listNotificationsForUser(c.env.DB, user.id)
  return c.json({ notifications }, 200)
})

invitationsRoutes.post('/api/notifications/:notificationId/read', async (c) => {
  const user = requireUser(c)
  const notificationId = c.req.param('notificationId')
  await markNotificationRead(c.env.DB, notificationId, user.id)
  return c.json({ ok: true }, 200)
})
