export type User = {
  id: string
  name: string
  email: string
}

export type Home = {
  id: string
  name: string
  createdByUserId?: string | null
}

export type AppVariables = {
  user: User | null
}

export type Member = {
  id: string
  homeId: string
  name: string
  userId?: string | null
  email?: string | null
  role?: 'admin' | 'member'
}

export type InvitationStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled'

export type HomeInvitation = {
  id: string
  homeId: string
  homeName: string
  inviterUserId: string
  inviterName: string
  inviteeUserId: string
  inviteeName: string
  inviteeEmail: string
  status: InvitationStatus
  createdAt: string
  respondedAt: string | null
}

export type AppNotification = {
  id: string
  type: string
  message: string
  homeId: string | null
  readAt: string | null
  createdAt: string
}

export type Share = {
  id: string
  memberId: string
  amountCents: number
  paidAt: string | null
}

export type Bill = {
  id: string
  homeId: string
  title: string
  totalCents: number
  shares: Share[]
}

export type Balance = {
  memberId: string
  name: string
  outstandingCents: number
}
