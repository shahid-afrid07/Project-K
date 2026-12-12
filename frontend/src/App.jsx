import { useCallback, useEffect, useRef, useState } from 'react'
import {
  extractErrorMessage,
  getHealth,
  getMetrics,
  getRecurringIssues,
  getTickets,
  loadSampleInbox,
  updateTicket,
} from './api'
import Chat from './components/Chat'
import { BoltIcon, InboxIcon, RefreshIcon, SlidersIcon } from './components/Icons'
import IngestPanel from './components/IngestPanel'
import SlaSettingsModal from './components/SlaSettingsModal'
import TicketDrawer from './components/TicketDrawer'
import BoardPage from './pages/BoardPage'
import DashboardPage from './pages/DashboardPage'

const INITIAL_METRICS = {
  total_tickets: 0,
  open_tickets: 0,
  overdue: 0,
  near_breach: 0,
  duplicates_blocked: 0,
  by_category: {},
  by_urgency: {},
  by_status: {},
}

export default function App() {
  const [view, setView] = useState('board') // 'board' | 'dashboard' | 'spam'
  const [health, setHealth] = useState({ api: 'checking', ollama: false })
  const [tickets, setTickets] = useState([])
  const [metrics, setMetrics] = useState(INITIAL_METRICS)
  const [recurringIssues, setRecurringIssues] = useState([])
  const [fetchedAt, setFetchedAt] = useState(() => Date.now())

  const [filters, setFilters] = useState({ category: '', urgency: '', overdue: false })
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingSample, setLoadingSample] = useState(false)
  const [movingTicketId, setMovingTicketId] = useState(null)

  const [selectedTicketId, setSelectedTicketId] = useState(null)
  const [ingestOpen, setIngestOpen] = useState(false)
  const [slaOpen, setSlaOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)

  const [banner, setBanner] = useState(null) // { type: 'error'|'success', text: string }
  const requestSeqRef = useRef(0)

  const refreshAll = useCallback(async () => {
    const seq = ++requestSeqRef.current
    setLoading(true)
    try {
      const ticketParams = {
        category: view === 'spam' ? 'spam' : filters.category || undefined,
        urgency: filters.urgency || undefined,
        overdue: view !== 'spam' && filters.overdue ? true : undefined,
      }

      const [healthRes, ticketsRes, metricsRes, clustersRes] = await Promise.allSettled([
        getHealth(),
        getTickets(ticketParams),
        getMetrics(),
        getRecurringIssues(),
      ])

      if (seq !== requestSeqRef.current) return

      if (healthRes.status === 'fulfilled') {
        setHealth(healthRes.value)
      } else {
        setHealth({ api: 'offline', ollama: false })
      }

      if (ticketsRes.status === 'fulfilled') {
        setTickets(Array.isArray(ticketsRes.value) ? ticketsRes.value : [])
        setFetchedAt(Date.now())
        setBanner((prev) => (prev?.type === 'error' ? null : prev))
      } else {
        setBanner({
          type: 'error',
          text: extractErrorMessage(
            ticketsRes.reason,
            'Cannot reach backend API on /api (port 8000).',
          ),
        })
      }

      if (metricsRes.status === 'fulfilled') {
        setMetrics({ ...INITIAL_METRICS, ...metricsRes.value })
      }
      if (clustersRes.status === 'fulfilled') {
        setRecurringIssues(Array.isArray(clustersRes.value) ? clustersRes.value : [])
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false)
      }
    }
  }, [filters, view])

  useEffect(() => {
    refreshAll()
  }, [refreshAll])

  // Periodic SLA / queue sync every 30s
  useEffect(() => {
    const interval = setInterval(refreshAll, 30000)
    return () => clearInterval(interval)
  }, [refreshAll])

  const handleLoadSample = async () => {
    setLoadingSample(true)
    setBanner(null)
    try {
      const res = await loadSampleInbox()
      setBanner({
        type: 'success',
        text: `Sample Inbox loaded: ${res.processed} processed · ${res.created} created · ${res.merged} merged · ${res.duplicates} duplicates blocked.`,
      })
      await refreshAll()
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err, 'Failed to load sample inbox') })
    } finally {
      setLoadingSample(false)
    }
  }

  const handleMoveStatus = async (ticketId, nextStatus) => {
    setMovingTicketId(ticketId)
    setBanner(null)
    try {
      await updateTicket(ticketId, { status: nextStatus })
      await refreshAll()
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Status change not allowed'),
      })
    } finally {
      setMovingTicketId(null)
    }
  }

  const kpiCards = [
    {
      label: 'Open Tickets',
      value: metrics.open_tickets,
      style: 'border-cyan-500/40 bg-slate-900 text-cyan-300',
    },
    {
      label: 'Near Breach',
      value: metrics.near_breach,
      style: 'border-amber-500/50 bg-slate-900 text-amber-300',
    },
    {
      label: 'Overdue',
      value: metrics.overdue,
      style: 'border-rose-500/60 bg-rose-950/30 text-rose-300',
    },
    {
      label: 'Duplicates Blocked',
      value: metrics.duplicates_blocked,
      style: 'border-indigo-500/50 bg-slate-900 text-indigo-300',
    },
    {
      label: 'Total Tickets',
      value: metrics.total_tickets,
      style: 'border-slate-700 bg-slate-900 text-white',
    },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand + Health */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 shadow-lg shadow-cyan-500/20">
              <BoltIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                  Project K
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                    health.api === 'ok'
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      health.api === 'ok' ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  API {health.api === 'ok' ? 'Online' : 'Offline'}
                </span>
                <span
                  className={`hidden rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase sm:inline-flex ${
                    health.ollama
                      ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  AI {health.ollama ? 'Ollama Ready' : 'Template Fallback'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Smart Email Triage &amp; Action Board
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center rounded-xl border border-slate-800 bg-slate-900 p-1">
            {[
              { key: 'board', label: 'Action Board' },
              { key: 'dashboard', label: 'Dashboard' },
              {
                key: 'spam',
                label: `Spam (${metrics.by_category?.spam || 0})`,
              },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setView(item.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  view === item.key
                    ? 'bg-cyan-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingSample}
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/70 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400 hover:text-slate-950 disabled:opacity-50"
            >
              <InboxIcon className="h-4 w-4" />
              {loadingSample ? 'Loading...' : 'Load Sample Inbox'}
            </button>

            <button
              type="button"
              onClick={() => setIngestOpen(true)}
              className="rounded-xl bg-cyan-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-cyan-300"
            >
              + Ingest Email
            </button>

            <button
              type="button"
              onClick={() => setSlaOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-100 hover:border-slate-500 hover:bg-slate-800"
            >
              <SlidersIcon className="h-4 w-4" />
              SLA Settings
            </button>

            <button
              type="button"
              title="Refresh"
              onClick={refreshAll}
              className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:border-slate-500 hover:bg-slate-800"
            >
              <RefreshIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6">
        {/* Global Feedback Banner */}
        {banner && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
              banner.type === 'error'
                ? 'border-rose-500/70 bg-rose-500/15 text-rose-100'
                : 'border-emerald-500/70 bg-emerald-500/15 text-emerald-100'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="font-bold underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Live Summary Counts */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className={`rounded-2xl border px-4 py-3 shadow-sm ${card.style}`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {card.label}
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold">{card.value ?? 0}</div>
            </div>
          ))}
        </section>

        {view === 'dashboard' ? (
          <DashboardPage
            metrics={metrics}
            recurringIssues={recurringIssues}
            onSelectTicket={setSelectedTicketId}
          />
        ) : (
          <BoardPage
            tickets={tickets}
            loading={loading}
            fetchedAt={fetchedAt}
            recurringIssues={recurringIssues}
            filters={filters}
            onFiltersChange={setFilters}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            spamMode={view === 'spam'}
            onSelectTicket={setSelectedTicketId}
            onMoveStatus={handleMoveStatus}
            movingTicketId={movingTicketId}
            onOpenIngest={() => setIngestOpen(true)}
            onLoadSample={handleLoadSample}
          />
        )}
      </main>

      {/* Modals & Drawers */}
      <IngestPanel
        isOpen={ingestOpen}
        onClose={() => setIngestOpen(false)}
        onIngested={refreshAll}
        onOpenTicket={(id) => setSelectedTicketId(id)}
      />

      <TicketDrawer
        ticketId={selectedTicketId}
        fetchedAt={fetchedAt}
        onClose={() => setSelectedTicketId(null)}
        onTicketUpdated={refreshAll}
        onOpenChatWithTicket={(id) => {
          setSelectedTicketId(id)
          setChatOpen(true)
        }}
      />

      <SlaSettingsModal
        isOpen={slaOpen}
        onClose={() => setSlaOpen(false)}
        onSaved={refreshAll}
      />

      <Chat
        isOpen={chatOpen}
        onToggle={() => setChatOpen((prev) => !prev)}
        activeTicketId={selectedTicketId}
        onSelectTicket={(id) => setSelectedTicketId(id)}
      />
    </div>
  )
}
