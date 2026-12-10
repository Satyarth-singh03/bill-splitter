import type { Balance, Bill, Home, HomeDetails, Member, Share } from '../types'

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

export function createBill(homeId: string, title: string, totalCents: number): Promise<Bill> {
  return requestJson<Bill>(`/api/homes/${encodeURIComponent(homeId)}/bills`, {
    method: 'POST',
    body: JSON.stringify({ title, totalCents }),
  })
}

export async function getBalances(homeId: string): Promise<Balance[]> {
  const data = await requestJson<{ balances: Balance[] }>(
    `/api/homes/${encodeURIComponent(homeId)}/balances`,
  )
  return data.balances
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
