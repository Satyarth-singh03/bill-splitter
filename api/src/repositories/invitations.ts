import { AppError } from '../errors'
import type { AppNotification, HomeInvitation, InvitationStatus, User } from '../types'
import { recordActivity } from './activity'
import { assertHomeAccess, assertHomeAdmin, findHomeById } from './homes'

type InvitationRow = {
  id: string
  home_id: string
  home_name: string
  inviter_user_id: string
  inviter_name: string
  invitee_user_id: string
  invitee_name: string
  invitee_email: string
  message: string | null
  status: InvitationStatus
  created_at: string
  responded_at: string | null
}

type NotificationRow = {
  id: string
  type: string
  message: string
  home_id: string | null
  read_at: string | null
  created_at: string
}

function toInvitation(row: InvitationRow): HomeInvitation {
  return {
    id: row.id,
    homeId: row.home_id,
    homeName: row.home_name,
    inviterUserId: row.inviter_user_id,
    inviterName: row.inviter_name,
    inviteeUserId: row.invitee_user_id,
    inviteeName: row.invitee_name,
    inviteeEmail: row.invitee_email,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    respondedAt: row.responded_at,
  }
}

export async function createHomeInvitation(
  db: D1Database,
  homeId: string,
  adminUser: User,
  inviteeEmail: string,
  message: string | null = null,
): Promise<HomeInvitation> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAdmin(db, home, adminUser)

  const invitee = await db
    .prepare('SELECT id, name, email FROM users WHERE email = ?')
    .bind(inviteeEmail)
    .first<{ id: string; name: string; email: string }>()

  if (!invitee) {
    throw new AppError(404, 'No registered user found with that email address')
  }

  if (invitee.id === adminUser.id) {
    throw new AppError(400, 'You cannot invite yourself')
  }

  const existingMember = await db
    .prepare('SELECT id FROM members WHERE home_id = ? AND user_id = ?')
    .bind(homeId, invitee.id)
    .first<{ id: string }>()

  if (existingMember) {
    throw new AppError(409, 'This user is already a member of the home')
  }

  const existingPending = await db
    .prepare(
      "SELECT id FROM home_invitations WHERE home_id = ? AND invitee_user_id = ? AND status = 'pending'",
    )
    .bind(homeId, invitee.id)
    .first<{ id: string }>()

  if (existingPending) {
    throw new AppError(409, 'An invitation is already pending for this user')
  }

  const invitationId = crypto.randomUUID()
  const notificationId = crypto.randomUUID()
  const nowIso = new Date().toISOString()

  await db.batch([
    db
      .prepare(
        `INSERT INTO home_invitations (id, home_id, inviter_user_id, invitee_user_id, message, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
      )
      .bind(invitationId, homeId, adminUser.id, invitee.id, message, nowIso),
    db
      .prepare(
        `INSERT INTO notifications (id, user_id, type, message, home_id, created_at)
         VALUES (?, ?, 'invitation_received', ?, ?, ?)`,
      )
      .bind(
        notificationId,
        invitee.id,
        `${adminUser.name} invited you to join ${home.name}.`,
        homeId,
        nowIso,
      ),
  ])

  await recordActivity(db, {
    homeId,
    actorUserId: adminUser.id,
    actorName: adminUser.name,
    action: 'invitation_sent',
    summary: `${adminUser.name} sent an invitation to ${invitee.name}.`,
  })

  return {
    id: invitationId,
    homeId,
    homeName: home.name,
    inviterUserId: adminUser.id,
    inviterName: adminUser.name,
    inviteeUserId: invitee.id,
    inviteeName: invitee.name,
    inviteeEmail: invitee.email,
    message,
    status: 'pending',
    createdAt: nowIso,
    respondedAt: null,
  }
}

export async function listInvitationsForHome(
  db: D1Database,
  homeId: string,
  user: User,
): Promise<HomeInvitation[]> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAccess(db, home, user)

  const result = await db
    .prepare(
      `SELECT
         i.id, i.home_id, h.name AS home_name,
         i.inviter_user_id, inviter.name AS inviter_name,
         i.invitee_user_id, invitee.name AS invitee_name, invitee.email AS invitee_email,
         i.message, i.status, i.created_at, i.responded_at
       FROM home_invitations i
       INNER JOIN homes h ON h.id = i.home_id
       INNER JOIN users inviter ON inviter.id = i.inviter_user_id
       INNER JOIN users invitee ON invitee.id = i.invitee_user_id
       WHERE i.home_id = ?
       ORDER BY i.created_at DESC`,
    )
    .bind(homeId)
    .all<InvitationRow>()

  return result.results.map(toInvitation)
}

export async function listInvitationsForUser(
  db: D1Database,
  userId: string,
): Promise<HomeInvitation[]> {
  const result = await db
    .prepare(
      `SELECT
         i.id, i.home_id, h.name AS home_name,
         i.inviter_user_id, inviter.name AS inviter_name,
         i.invitee_user_id, invitee.name AS invitee_name, invitee.email AS invitee_email,
         i.message, i.status, i.created_at, i.responded_at
       FROM home_invitations i
       INNER JOIN homes h ON h.id = i.home_id
       INNER JOIN users inviter ON inviter.id = i.inviter_user_id
       INNER JOIN users invitee ON invitee.id = i.invitee_user_id
       WHERE i.invitee_user_id = ?
       ORDER BY i.created_at DESC`,
    )
    .bind(userId)
    .all<InvitationRow>()

  return result.results.map(toInvitation)
}

export async function countPendingInvitationsForUser(
  db: D1Database,
  userId: string,
): Promise<number> {
  const row = await db
    .prepare(
      "SELECT COUNT(*) AS count FROM home_invitations WHERE invitee_user_id = ? AND status = 'pending'",
    )
    .bind(userId)
    .first<{ count: number }>()
  return Number(row?.count ?? 0)
}

export async function respondToInvitation(
  db: D1Database,
  invitationId: string,
  user: User,
  action: 'accept' | 'reject',
): Promise<HomeInvitation> {
  const row = await db
    .prepare(
      `SELECT
         i.id, i.home_id, h.name AS home_name,
         i.inviter_user_id, inviter.name AS inviter_name,
         i.invitee_user_id, invitee.name AS invitee_name, invitee.email AS invitee_email,
         i.message, i.status, i.created_at, i.responded_at
       FROM home_invitations i
       INNER JOIN homes h ON h.id = i.home_id
       INNER JOIN users inviter ON inviter.id = i.inviter_user_id
       INNER JOIN users invitee ON invitee.id = i.invitee_user_id
       WHERE i.id = ?`,
    )
    .bind(invitationId)
    .first<InvitationRow>()

  if (!row) {
    throw new AppError(404, 'Invitation not found')
  }

  if (row.invitee_user_id !== user.id) {
    throw new AppError(403, "You don't have permission to perform this action")
  }

  if (row.status !== 'pending') {
    throw new AppError(409, `This invitation has already been ${row.status}`)
  }

  const nextStatus: InvitationStatus = action === 'accept' ? 'accepted' : 'rejected'
  const nowIso = new Date().toISOString()
  const notificationId = crypto.randomUUID()
  const notificationMsg =
    action === 'accept'
      ? `${user.name} accepted your invitation to join ${row.home_name}.`
      : `${user.name} declined your invitation to join ${row.home_name}.`

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        "UPDATE home_invitations SET status = ?, responded_at = ? WHERE id = ? AND status = 'pending'",
      )
      .bind(nextStatus, nowIso, invitationId),
    db
      .prepare(
        `INSERT INTO notifications (id, user_id, type, message, home_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        notificationId,
        row.inviter_user_id,
        action === 'accept' ? 'invitation_accepted' : 'invitation_rejected',
        notificationMsg,
        row.home_id,
        nowIso,
      ),
  ]

  if (action === 'accept') {
    const memberId = crypto.randomUUID()
    statements.push(
      db
        .prepare(
          `INSERT INTO members (id, home_id, name, position, user_id, role)
           SELECT ?, ?, ?, COALESCE(MAX(position), -1) + 1, ?, 'member'
           FROM members
           WHERE home_id = ?`,
        )
        .bind(memberId, row.home_id, user.name, user.id, row.home_id),
    )
  }

  await db.batch(statements)

  if (action === 'accept') {
    await recordActivity(db, {
      homeId: row.home_id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'invitation_accepted',
      summary: `${user.name} accepted the invitation and joined ${row.home_name}.`,
    })
  }

  return {
    ...toInvitation(row),
    status: nextStatus,
    respondedAt: nowIso,
  }
}

export async function cancelInvitation(
  db: D1Database,
  homeId: string,
  invitationId: string,
  adminUser: User,
): Promise<void> {
  const home = await findHomeById(db, homeId)
  if (!home) {
    throw new AppError(404, 'Home not found')
  }
  await assertHomeAdmin(db, home, adminUser)

  const result = await db
    .prepare(
      "UPDATE home_invitations SET status = 'cancelled', responded_at = ? WHERE id = ? AND home_id = ? AND status = 'pending'",
    )
    .bind(new Date().toISOString(), invitationId, homeId)
    .run()

  if (result.meta.changes === 0) {
    throw new AppError(404, 'Pending invitation not found')
  }
}

export async function listNotificationsForUser(
  db: D1Database,
  userId: string,
): Promise<AppNotification[]> {
  const result = await db
    .prepare(
      `SELECT id, type, message, home_id, read_at, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 30`,
    )
    .bind(userId)
    .all<NotificationRow>()

  return result.results.map((row) => ({
    id: row.id,
    type: row.type,
    message: row.message,
    homeId: row.home_id,
    readAt: row.read_at,
    createdAt: row.created_at,
  }))
}

export async function markNotificationRead(
  db: D1Database,
  notificationId: string,
  userId: string,
): Promise<void> {
  const result = await db
    .prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?')
    .bind(new Date().toISOString(), notificationId, userId)
    .run()

  if (result.meta.changes === 0) {
    throw new AppError(404, 'Notification not found')
  }
}
