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
}

export type Member = {
  id: string
  homeId: string
  name: string
}

export type HomeDetails = Home & {
  members: Member[]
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
