import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import * as api from '../api/client'
import { ActivityLogPanel } from '../components/ActivityLogPanel'
import { BalancesPanel } from '../components/BalancesPanel'
import { BillsPanel } from '../components/BillsPanel'
import { CreateBillForm } from '../components/CreateBillForm'
import { HomeSelector } from '../components/HomeSelector'
import { InvitationsPanel } from '../components/InvitationsPanel'
import { MembersPanel } from '../components/MembersPanel'
import { useAuth } from '../context/AuthContext'
import type {
  ActivityLog,
  AppNotification,
  Bill,
  DashboardSummary,
  Home,
  HomeInvitation,
  Member,
  MemberNetBalance,
  SettlementSuggestion,
} from '../types'
import { formatCents } from '../utils/format'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  const { user, loading: authLoading } = useAuth()

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null)
  const [homes, setHomes] = useState<Home[]>([])
  const [myInvitations, setMyInvitations] = useState<HomeInvitation[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [selectedHomeId, setSelectedHomeId] = useState<string | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [homeInvitations, setHomeInvitations] = useState<HomeInvitation[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [netBalances, setNetBalances] = useState<MemberNetBalance[]>([])
  const [settlements, setSettlements] = useState<SettlementSuggestion[]>([])
  const [activity, setActivity] = useState<ActivityLog[]>([])

  const [initialLoading, setInitialLoading] = useState(false)
  const [homeLoading, setHomeLoading] = useState(false)
  const [isSlow, setIsSlow] = useState(false)
  const [pageError, setPageError] = useState<string | null>(null)
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [payingShareIds, setPayingShareIds] = useState<Set<string>>(() => new Set())

  const loadHomeData = useCallback(async (homeId: string) => {
    setHomeLoading(true)
    setPageError(null)
    const slowTimer = window.setTimeout(() => setIsSlow(true), 1500)

    try {
      const [details, invitationsForHome, homeBills, settlementSummary, homeActivity] =
        await Promise.all([
          api.getHomeDetails(homeId),
          api.listHomeInvitations(homeId),
          api.listBills(homeId),
          api.getHomeSettlements(homeId),
          api.listHomeActivity(homeId),
        ])
      setMembers(details.members)
      setHomeInvitations(invitationsForHome)
      setBills(homeBills)
      setNetBalances(settlementSummary.netBalances)
      setSettlements(settlementSummary.settlements)
      setActivity(homeActivity)
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to load home details.')
    } finally {
      window.clearTimeout(slowTimer)
      setIsSlow(false)
      setHomeLoading(false)
    }
  }, [])

  const loadDashboardAndHomes = useCallback(async () => {
    setInitialLoading(true)
    setPageError(null)
    const slowTimer = window.setTimeout(() => setIsSlow(true), 1500)

    try {
      const [summary, fetchedHomes, invites, notifs] = await Promise.all([
        api.getDashboard(),
        api.listHomes(),
        api.listMyInvitations(),
        api.listNotifications(),
      ])
      setDashboard(summary)
      setHomes(fetchedHomes)
      setMyInvitations(invites)
      setNotifications(notifs)
      setSelectedHomeId((prev) => {
        if (prev && fetchedHomes.some((h) => h.id === prev)) return prev
        return fetchedHomes[0]?.id ?? null
      })
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to load dashboard.')
    } finally {
      window.clearTimeout(slowTimer)
      setIsSlow(false)
      setInitialLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!authLoading && user) {
      void loadDashboardAndHomes()
    } else if (!authLoading && !user) {
      setDashboard(null)
      setHomes([])
      setMyInvitations([])
      setNotifications([])
      setSelectedHomeId(null)
      setMembers([])
      setHomeInvitations([])
      setBills([])
      setNetBalances([])
      setSettlements([])
    }
  }, [authLoading, user, loadDashboardAndHomes])

  useEffect(() => {
    setPaymentError(null)
    if (user && selectedHomeId) {
      void loadHomeData(selectedHomeId)
    } else {
      setMembers([])
      setHomeInvitations([])
      setBills([])
      setNetBalances([])
      setSettlements([])
    }
  }, [user, selectedHomeId, loadHomeData])

  async function handleCreateHome(name: string) {
    const created = await api.createHome(name)
    setHomes((prev) => [created, ...prev])
    setSelectedHomeId(created.id)
    await loadDashboardAndHomes()
  }

  async function handleInviteMember(email: string) {
    if (!selectedHomeId) return
    await api.sendInvitation(selectedHomeId, email)
    await loadHomeData(selectedHomeId)
  }

  async function handleCancelInvitation(invitationId: string) {
    if (!selectedHomeId) return
    await api.cancelInvitation(selectedHomeId, invitationId)
    await loadHomeData(selectedHomeId)
  }

  async function handleRespondInvitation(invitationId: string, action: 'accept' | 'reject') {
    const updated = await api.respondToInvitation(invitationId, action)
    await loadDashboardAndHomes()
    if (action === 'accept') {
      setSelectedHomeId(updated.homeId)
    }
  }

  async function handleMarkNotificationRead(notificationId: string) {
    await api.markNotificationRead(notificationId)
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, readAt: new Date().toISOString() } : n)),
    )
  }

  async function handleCreateBill(input: {
    title: string
    totalCents: number
    description?: string
    category?: string
    expenseDate?: string
    paidByMemberId?: string
    participantMemberIds?: string[]
    splitMethod?: 'equal' | 'custom'
    customShares?: Array<{ memberId: string; amountCents: number }>
  }) {
    if (!selectedHomeId) return
    await api.createBill(selectedHomeId, input)
    await Promise.all([loadHomeData(selectedHomeId), loadDashboardAndHomes()])
  }

  async function handleUpdateBill(
    billId: string,
    input: { title: string; description?: string; category?: string; expenseDate?: string },
  ) {
    if (!selectedHomeId) return
    await api.updateBill(selectedHomeId, billId, input)
    await loadHomeData(selectedHomeId)
  }

  async function handlePayShare(billId: string, shareId: string) {
    if (!selectedHomeId || payingShareIds.has(shareId)) return

    setPaymentError(null)
    setPayingShareIds((prev) => new Set(prev).add(shareId))
    const slowTimer = window.setTimeout(() => setIsSlow(true), 1500)

    try {
      const idempotencyKey = crypto.randomUUID()
      const updatedShare = await api.payShare(billId, shareId, idempotencyKey)

      setBills((prev) =>
        prev.map((bill) =>
          bill.id !== billId
            ? bill
            : {
                ...bill,
                shares: bill.shares.map((share) => (share.id === shareId ? updatedShare : share)),
              },
        ),
      )

      const [settlementSummary, updatedActivity, summary] = await Promise.all([
        api.getHomeSettlements(selectedHomeId),
        api.listHomeActivity(selectedHomeId),
        api.getDashboard(),
      ])
      setNetBalances(settlementSummary.netBalances)
      setSettlements(settlementSummary.settlements)
      setActivity(updatedActivity)
      setDashboard(summary)
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Payment failed. Share remains unpaid.')
    } finally {
      window.clearTimeout(slowTimer)
      setIsSlow(false)
      setPayingShareIds((prev) => {
        const next = new Set(prev)
        next.delete(shareId)
        return next
      })
    }
  }

  if (authLoading || initialLoading) {
    return (
      <main>
        <div className="card">
          <p className="muted">Loading your workspace...</p>
        </div>
      </main>
    )
  }

  if (!user) {
    return (
      <main className="auth-container">
        <section className="card auth-card" style={{ textAlign: 'center' }}>
          <h2>Welcome to Bill Splitter</h2>
          <p className="muted" style={{ marginBottom: 18 }}>
            Sign in or create an account to manage shared homes, split household bills, and track
            balances.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <Link to="/login" className="nav-link nav-link-primary">
              Log in
            </Link>
            <Link to="/register" className="nav-link">
              Create account
            </Link>
          </div>
        </section>
      </main>
    )
  }

  const isSelectedHomeAdmin =
    members.some((m) => m.userId === user.id && m.role === 'admin') ||
    (dashboard?.createdHomes.some((h) => h.id === selectedHomeId) ?? false)

  const selectedHome = homes.find((h) => h.id === selectedHomeId) ?? null
  const totalHomeExpensesCents = bills.reduce((sum, bill) => sum + bill.totalCents, 0)
  const pendingHomeInvitesCount = homeInvitations.filter((inv) => inv.status === 'pending').length

  return (
    <main>
      {pageError ? (
        <div className="alert alert-error" role="alert">
          <span>{pageError}</span>
          <button
            type="button"
            className="secondary"
            style={{ marginLeft: 10 }}
            onClick={() =>
              selectedHomeId ? loadHomeData(selectedHomeId) : loadDashboardAndHomes()
            }
          >
            Retry
          </button>
        </div>
      ) : null}

      {isSlow ? (
        <div className="alert alert-info" role="status">
          The server is taking longer than usual to respond...
        </div>
      ) : null}

      {dashboard ? (
        <section className="dashboard-stats" aria-label="Account summary">
          <div className="card stat-card">
            <span className="muted">Homes created</span>
            <strong className="stat-value">{dashboard.createdHomes.length}</strong>
          </div>
          <div className="card stat-card">
            <span className="muted">Homes joined</span>
            <strong className="stat-value">{dashboard.memberHomes.length}</strong>
          </div>
          <div className="card stat-card">
            <span className="muted">Pending invitations</span>
            <strong className="stat-value">{dashboard.pendingInvitationsCount}</strong>
          </div>
          <div className="card stat-card">
            <span className="muted">Net balance</span>
            <strong className="stat-value">{formatCents(dashboard.netBalancePaise)}</strong>
          </div>
        </section>
      ) : null}

      <InvitationsPanel
        invitations={myInvitations}
        notifications={notifications}
        onRespond={handleRespondInvitation}
        onMarkRead={handleMarkNotificationRead}
      />

      <div className="grid-layout">
        <div className="stack">
          <HomeSelector
            homes={homes}
            selectedHomeId={selectedHomeId}
            onSelectHome={setSelectedHomeId}
            onCreateHome={handleCreateHome}
          />

          {selectedHomeId ? (
            <>
              <MembersPanel
                members={members}
                isAdmin={isSelectedHomeAdmin}
                invitations={homeInvitations}
                onInviteMember={handleInviteMember}
                onCancelInvitation={handleCancelInvitation}
              />
              <CreateBillForm
                members={members}
                currentUserId={user.id}
                onCreateBill={handleCreateBill}
              />
            </>
          ) : null}
        </div>

        <div className="stack">
          {selectedHomeId ? (
            <>
              {selectedHome ? (
                <section className="card" aria-label="Shared home summary">
                  <div className="bill-header" style={{ marginBottom: 0 }}>
                    <div>
                      <h2 style={{ margin: 0 }}>{selectedHome.name}</h2>
                      <p className="muted">
                        {members.length} {members.length === 1 ? 'member' : 'members'} ·{' '}
                        {pendingHomeInvitesCount} pending{' '}
                        {pendingHomeInvitesCount === 1 ? 'invitation' : 'invitations'}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="muted">Total expenses</span>
                      <div className="bill-total">{formatCents(totalHomeExpensesCents)}</div>
                    </div>
                  </div>
                </section>
              ) : null}
              <BalancesPanel
                netBalances={netBalances}
                settlements={settlements}
                loading={homeLoading}
              />
              <BillsPanel
                bills={bills}
                members={members}
                currentUserId={user.id}
                isAdmin={isSelectedHomeAdmin}
                loading={homeLoading}
                payingShareIds={payingShareIds}
                paymentError={paymentError}
                onDismissPaymentError={() => setPaymentError(null)}
                onPayShare={handlePayShare}
                onUpdateBill={handleUpdateBill}
              />
              <ActivityLogPanel activity={activity} loading={homeLoading} />
            </>
          ) : (
            <section className="card">
              <h2>Getting Started</h2>
              <p className="muted">
                You haven&apos;t created or joined any homes yet. Create your first home on the left
                or accept an invitation above.
              </p>
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
