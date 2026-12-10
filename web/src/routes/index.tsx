import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import * as api from '../api/client'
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
          <span>{pageError}</span>{' '}
          <button
            type="button"
            className="secondary"
            style={{ marginLeft: 8 }}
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
            <section className="card">
              <h2>Overview</h2>
              {homeLoading ? (
                <p className="muted">Loading home data...</p>
              ) : (
                <p className="muted">
                  {bills.length} {bills.length === 1 ? 'bill' : 'bills'} and {balances.length}{' '}
                  {balances.length === 1 ? 'member balance' : 'member balances'} loaded. Full bills
                  and payments UI coming in Milestone 7.
                </p>
              )}
            </section>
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
