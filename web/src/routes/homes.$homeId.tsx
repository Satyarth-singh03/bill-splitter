import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import * as api from '../api/client'
import { ActivityLogPanel } from '../components/ActivityLogPanel'
import { BalancesPanel } from '../components/BalancesPanel'
import { BillsPanel } from '../components/BillsPanel'
import { CreateBillForm } from '../components/CreateBillForm'
import { InviteMemberModal } from '../components/InviteMemberModal'
import { useAuth } from '../context/AuthContext'
import type {
  ActivityLog,
  Bill,
  HomeDetails,
  HomeInvitation,
  MemberNetBalance,
  SettlementSuggestion,
} from '../types'
import { formatCents } from '../utils/format'

export const Route = createFileRoute('/homes/$homeId')({
  component: HomeWorkspacePage,
})

function HomeWorkspacePage() {
  const { homeId } = Route.useParams()
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()

  const [home, setHome] = useState<HomeDetails | null>(null)
  const [invitations, setInvitations] = useState<HomeInvitation[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [netBalances, setNetBalances] = useState<MemberNetBalance[]>([])
  const [settlements, setSettlements] = useState<SettlementSuggestion[]>([])
  const [activity, setActivity] = useState<ActivityLog[]>([])

  const [loading, setLoading] = useState(true)
  const [isSlow, setIsSlow] = useState(false)
  const [pageError, setPageError] = useState<string | null>(null)
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [payingShareIds, setPayingShareIds] = useState<Set<string>>(() => new Set())
  const [showInviteModal, setShowInviteModal] = useState(false)

  useEffect(() => {
    if (!authLoading && !user) {
      void navigate({ to: '/login' })
    }
  }, [authLoading, user, navigate])

  const loadHomeData = useCallback(async () => {
    setLoading(true)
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
      setHome(details)
      setInvitations(invitationsForHome)
      setBills(homeBills)
      setNetBalances(settlementSummary.netBalances)
      setSettlements(settlementSummary.settlements)
      setActivity(homeActivity)
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to load this home.')
    } finally {
      window.clearTimeout(slowTimer)
      setIsSlow(false)
      setLoading(false)
    }
  }, [homeId])

  useEffect(() => {
    if (!authLoading && user) {
      void loadHomeData()
    }
  }, [authLoading, user, loadHomeData])

  async function handleInviteMember(email: string, message?: string) {
    await api.sendInvitation(homeId, email, message)
    await loadHomeData()
  }

  async function handleCancelInvitation(invitationId: string) {
    await api.cancelInvitation(homeId, invitationId)
    await loadHomeData()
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
    await api.createBill(homeId, input)
    await loadHomeData()
  }

  async function handleUpdateBill(
    billId: string,
    input: { title: string; description?: string; category?: string; expenseDate?: string },
  ) {
    await api.updateBill(homeId, billId, input)
    await loadHomeData()
  }

  async function handlePayShare(billId: string, shareId: string) {
    if (payingShareIds.has(shareId)) return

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

      const [settlementSummary, updatedActivity] = await Promise.all([
        api.getHomeSettlements(homeId),
        api.listHomeActivity(homeId),
      ])
      setNetBalances(settlementSummary.netBalances)
      setSettlements(settlementSummary.settlements)
      setActivity(updatedActivity)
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

  if (authLoading || (loading && !home && !pageError)) {
    return (
      <main>
        <div className="card">
          <p className="muted">Loading home...</p>
        </div>
      </main>
    )
  }

  if (!user) {
    return null
  }

  if (pageError && !home) {
    return (
      <main>
        <div style={{ marginBottom: 16 }}>
          <Link to="/" className="nav-link">
            &larr; Back to Homes
          </Link>
        </div>
        <div className="alert alert-error" role="alert">
          <span>{pageError}</span>
          <button
            type="button"
            className="secondary"
            style={{ marginLeft: 10 }}
            onClick={() => void loadHomeData()}
          >
            Retry
          </button>
        </div>
      </main>
    )
  }

  const members = home?.members ?? []
  const isAdmin = members.some((m) => m.userId === user.id && m.role === 'admin')
  const totalExpensesCents = bills.reduce((sum, bill) => sum + bill.totalCents, 0)

  return (
    <main>
      <div style={{ marginBottom: 16 }}>
        <Link to="/" className="nav-link">
          &larr; Back to Homes
        </Link>
      </div>

      {pageError ? (
        <div className="alert alert-error" role="alert">
          <span>{pageError}</span>
        </div>
      ) : null}

      {isSlow ? (
        <div className="alert alert-info" role="status">
          The server is taking longer than usual to respond...
        </div>
      ) : null}

      {home ? (
        <section className="card home-workspace-header" aria-label="Home header">
          <div>
            <h2 className="home-workspace-title">{home.name}</h2>
            <p className="muted">
              {members.length} {members.length === 1 ? 'member' : 'members'} &middot; Total
              expenses: <strong>{formatCents(totalExpensesCents)}</strong>
            </p>
            <div className="member-chips" style={{ marginTop: 10 }}>
              {members.map((member) => (
                <span key={member.id} className="member-chip">
                  {member.name}
                  {member.role === 'admin' ? ' (Admin)' : ''}
                </span>
              ))}
            </div>
          </div>

          {isAdmin ? (
            <button type="button" onClick={() => setShowInviteModal(true)}>
              Add Members
            </button>
          ) : null}
        </section>
      ) : null}

      <div className="grid-layout">
        <div className="stack">
          <BalancesPanel netBalances={netBalances} settlements={settlements} loading={loading} />
          <CreateBillForm
            members={members}
            currentUserId={user.id}
            onCreateBill={handleCreateBill}
          />
        </div>

        <div className="stack">
          <BillsPanel
            bills={bills}
            members={members}
            currentUserId={user.id}
            isAdmin={isAdmin}
            loading={loading}
            payingShareIds={payingShareIds}
            paymentError={paymentError}
            onDismissPaymentError={() => setPaymentError(null)}
            onPayShare={handlePayShare}
            onUpdateBill={handleUpdateBill}
          />
          <ActivityLogPanel activity={activity} loading={loading} />
        </div>
      </div>

      {showInviteModal && home ? (
        <InviteMemberModal
          homeName={home.name}
          invitations={invitations}
          onInvite={handleInviteMember}
          onCancelInvitation={handleCancelInvitation}
          onClose={() => setShowInviteModal(false)}
        />
      ) : null}
    </main>
  )
}
