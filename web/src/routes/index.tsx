import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import * as api from '../api/client'
import { BalancesPanel } from '../components/BalancesPanel'
import { BillsPanel } from '../components/BillsPanel'
import { CreateBillForm } from '../components/CreateBillForm'
import { HomeSelector } from '../components/HomeSelector'
import { MembersPanel } from '../components/MembersPanel'
import type { Balance, Bill, Home, Member } from '../types'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  const [homes, setHomes] = useState<Home[]>([])
  const [selectedHomeId, setSelectedHomeId] = useState<string | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [balances, setBalances] = useState<Balance[]>([])

  const [initialLoading, setInitialLoading] = useState(true)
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
      const [details, homeBills, homeBalances] = await Promise.all([
        api.getHomeDetails(homeId),
        api.listBills(homeId),
        api.getBalances(homeId),
      ])
      setMembers(details.members)
      setBills(homeBills)
      setBalances(homeBalances)
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to load home details.')
    } finally {
      window.clearTimeout(slowTimer)
      setIsSlow(false)
      setHomeLoading(false)
    }
  }, [])

  const loadHomes = useCallback(async () => {
    setInitialLoading(true)
    setPageError(null)
    const slowTimer = window.setTimeout(() => setIsSlow(true), 1500)

    try {
      const fetchedHomes = await api.listHomes()
      setHomes(fetchedHomes)
      const firstHome = fetchedHomes[0]
      if (firstHome) {
        setSelectedHomeId(firstHome.id)
      }
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to load homes.')
    } finally {
      window.clearTimeout(slowTimer)
      setIsSlow(false)
      setInitialLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadHomes()
  }, [loadHomes])

  useEffect(() => {
    setPaymentError(null)
    if (selectedHomeId) {
      void loadHomeData(selectedHomeId)
    } else {
      setMembers([])
      setBills([])
      setBalances([])
    }
  }, [selectedHomeId, loadHomeData])

  async function handleCreateHome(name: string) {
    const created = await api.createHome(name)
    setHomes((prev) => [created, ...prev])
    setSelectedHomeId(created.id)
  }

  async function handleAddMember(name: string) {
    if (!selectedHomeId) return
    await api.addMember(selectedHomeId, name)
    await loadHomeData(selectedHomeId)
  }

  async function handleCreateBill(title: string, totalCents: number) {
    if (!selectedHomeId) return
    await api.createBill(selectedHomeId, title, totalCents)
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

      const updatedBalances = await api.getBalances(selectedHomeId)
      setBalances(updatedBalances)
    } catch (err) {
      // Keep the share unpaid in UI state when payment fails.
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

  if (initialLoading) {
    return (
      <main>
        <div className="card">
          <p className="muted">Loading homes...</p>
          {isSlow ? (
            <p className="muted" style={{ marginTop: 8 }}>
              Still waiting for the server to respond...
            </p>
          ) : null}
        </div>
      </main>
    )
  }

  return (
    <main>
      {pageError ? (
        <div className="alert alert-error" role="alert">
          <span>{pageError}</span>
          <button
            type="button"
            className="secondary"
            style={{ marginLeft: 10 }}
            onClick={() => (selectedHomeId ? loadHomeData(selectedHomeId) : loadHomes())}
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
              <MembersPanel members={members} onAddMember={handleAddMember} />
              <CreateBillForm memberCount={members.length} onCreateBill={handleCreateBill} />
            </>
          ) : null}
        </div>

        <div className="stack">
          {selectedHomeId ? (
            <>
              <BalancesPanel balances={balances} loading={homeLoading} />
              <BillsPanel
                bills={bills}
                members={members}
                loading={homeLoading}
                payingShareIds={payingShareIds}
                paymentError={paymentError}
                onDismissPaymentError={() => setPaymentError(null)}
                onPayShare={handlePayShare}
              />
            </>
          ) : (
            <section className="card">
              <h2>Getting Started</h2>
              <p className="muted">Create a home on the left to start adding members and bills.</p>
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
