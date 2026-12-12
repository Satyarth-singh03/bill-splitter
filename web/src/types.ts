export type User = {
  id: string
  name: string
  email: string
}

export type DashboardSummary = {
  user: User
  createdHomes: Home[]
  memberHomes: Home[]
  pendingInvitationsCount: number
  totalOutstandingPaise: number
  netBalancePaise: number
}

export type Home = {
  id: string
  name: string
  memberCount?: number
  role?: 'admin' | 'member'
}

export type Member = {
  id: string
  homeId: string
  name: string
  userId?: string | null
  email?: string | null
  role?: 'admin' | 'member'
}

export type HomeInvitation = {
  id: string
  homeId: string
  homeName: string
  inviterUserId: string
  inviterName: string
  inviteeUserId: string
  inviteeName: string
  inviteeEmail: string
  message: string | null
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled'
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

export type ActivityLog = {
  id: string
  homeId: string
  actorUserId: string | null
  actorName: string
  action: string
  summary: string
  createdAt: string
}

export type HomeDetails = Home & {
  members: Member[]
}

export type Share = {
  id: string
  memberId: string
  memberName?: string
  amountCents: number
  paidAt: string | null
  verifiedByUserId?: string | null
  verifiedByName?: string | null
}

export type Bill = {
  id: string
  homeId: string
  title: string
  totalCents: number
  description?: string | null
  category?: string
  expenseDate?: string | null
  splitMethod?: 'equal' | 'custom'
  paidByMemberId?: string | null
  paidByName?: string | null
  createdByUserId?: string | null
  createdByName?: string | null
  createdAt?: string
  updatedAt?: string | null
  shares: Share[]
}

export type Balance = {
  memberId: string
  name: string
  outstandingCents: number
}

export type MemberNetBalance = {
  memberId: string
  name: string
  totalPaidCents: number
  totalShareCents: number
  unpaidOwedCents: number
  unpaidReceivableCents: number
  netCents: number
}

export type SettlementSuggestion = {
  fromMemberId: string
  fromName: string
  toMemberId: string
  toName: string
  amountCents: number
}
