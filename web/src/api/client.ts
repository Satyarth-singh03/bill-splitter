import type {
  ActivityLog,
  AppNotification,
  Balance,
  Bill,
  DashboardSummary,
  Home,
  HomeDetails,
  HomeInvitation,
  Member,
  MemberNetBalance,
  SettlementSuggestion,
  Share,
  User,
} from '../types'

const REQUEST_TIMEOUT_MS = 15_000

export class ApiClientError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const headers = new Headers(init.headers)
    if (init.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }

    const response = await fetch(path, {
      ...init,
      credentials: 'include',
      headers,
      signal: controller.signal,
    })

    const text = await response.text()
    let parsed: unknown = null
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = null
      }
    }

    if (!response.ok) {
      const errorMessage =
        typeof parsed === 'object' &&
        parsed !== null &&
        'error' in parsed &&
        typeof (parsed as { error: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : `Request failed with status ${response.status}`
      throw new ApiClientError(response.status, errorMessage)
    }

    if (parsed === null) {
      throw new ApiClientError(response.status, 'Unexpected empty response from server')
    }

    return parsed as T
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError(408, 'Request timed out. Please try again.')
    }
    throw new ApiClientError(0, 'Unable to reach the server. Please check your connection.')
  } finally {
    window.clearTimeout(timeoutId)
  }
}

export async function register(input: {
  name: string
  email: string
  password: string
  confirmPassword: string
}): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return data.user
}

export async function login(input: { email: string; password: string }): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return data.user
}

export async function logout(): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' })
}

export async function getMe(): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/me')
  return data.user
}

export function getDashboard(): Promise<DashboardSummary> {
  return requestJson<DashboardSummary>('/api/dashboard')
}

export async function listMyInvitations(): Promise<HomeInvitation[]> {
  const data = await requestJson<{ invitations: HomeInvitation[] }>('/api/invitations')
  return data.invitations
}

export async function listHomeInvitations(homeId: string): Promise<HomeInvitation[]> {
  const data = await requestJson<{ invitations: HomeInvitation[] }>(
    `/api/homes/${encodeURIComponent(homeId)}/invitations`,
  )
  return data.invitations
}

export async function sendInvitation(
  homeId: string,
  email: string,
  message?: string,
): Promise<HomeInvitation> {
  const data = await requestJson<{ invitation: HomeInvitation }>(
    `/api/homes/${encodeURIComponent(homeId)}/invitations`,
    {
      method: 'POST',
      body: JSON.stringify({ email, message: message?.trim() || undefined }),
    },
  )
  return data.invitation
}

export async function respondToInvitation(
  invitationId: string,
  action: 'accept' | 'reject',
): Promise<HomeInvitation> {
  const data = await requestJson<{ invitation: HomeInvitation }>(
    `/api/invitations/${encodeURIComponent(invitationId)}/respond`,
    {
      method: 'POST',
      body: JSON.stringify({ action }),
    },
  )
  return data.invitation
}

export async function cancelInvitation(homeId: string, invitationId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/homes/${encodeURIComponent(homeId)}/invitations/${encodeURIComponent(invitationId)}/cancel`,
    { method: 'POST' },
  )
}

export async function listNotifications(): Promise<AppNotification[]> {
  const data = await requestJson<{ notifications: AppNotification[] }>('/api/notifications')
  return data.notifications
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'POST' },
  )
}

export async function listHomeActivity(homeId: string): Promise<ActivityLog[]> {
  const data = await requestJson<{ activity: ActivityLog[] }>(
    `/api/homes/${encodeURIComponent(homeId)}/activity`,
  )
  return data.activity
}

export async function listHomes(): Promise<Home[]> {
  const data = await requestJson<{ homes: Home[] }>('/api/homes')
  return data.homes
}

export function createHome(name: string): Promise<Home> {
  return requestJson<Home>('/api/homes', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export function getHomeDetails(homeId: string): Promise<HomeDetails> {
  return requestJson<HomeDetails>(`/api/homes/${encodeURIComponent(homeId)}`)
}

export function addMember(homeId: string, name: string): Promise<Member> {
  return requestJson<Member>(`/api/homes/${encodeURIComponent(homeId)}/members`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export async function listBills(homeId: string): Promise<Bill[]> {
  const data = await requestJson<{ bills: Bill[] }>(
    `/api/homes/${encodeURIComponent(homeId)}/bills`,
  )
  return data.bills
}

export function createBill(
  homeId: string,
  input: {
    title: string
    totalCents: number
    description?: string
    category?: string
    expenseDate?: string
    paidByMemberId?: string
    participantMemberIds?: string[]
    splitMethod?: 'equal' | 'custom'
    customShares?: Array<{ memberId: string; amountCents: number }>
  },
): Promise<Bill> {
  return requestJson<Bill>(`/api/homes/${encodeURIComponent(homeId)}/bills`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateBill(
  homeId: string,
  billId: string,
  input: {
    title: string
    description?: string
    category?: string
    expenseDate?: string
  },
): Promise<Bill> {
  return requestJson<Bill>(
    `/api/homes/${encodeURIComponent(homeId)}/bills/${encodeURIComponent(billId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  )
}

export async function getBalances(homeId: string): Promise<Balance[]> {
  const data = await requestJson<{ balances: Balance[] }>(
    `/api/homes/${encodeURIComponent(homeId)}/balances`,
  )
  return data.balances
}

export function getHomeSettlements(homeId: string): Promise<{
  netBalances: MemberNetBalance[]
  settlements: SettlementSuggestion[]
}> {
  return requestJson<{
    netBalances: MemberNetBalance[]
    settlements: SettlementSuggestion[]
  }>(`/api/homes/${encodeURIComponent(homeId)}/settlements`)
}

export function payShare(billId: string, shareId: string, idempotencyKey: string): Promise<Share> {
  return requestJson<Share>(
    `/api/bills/${encodeURIComponent(billId)}/shares/${encodeURIComponent(shareId)}/pay`,
    {
      method: 'POST',
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
    },
  )
}
