import { STATUS_COLUMNS, URGENCY_META } from '../constants'
import { AlertIcon, SearchIcon } from '../components/Icons'
import TicketCard from '../components/TicketCard'

export default function BoardPage({
  tickets,
  loading,
  fetchedAt,
  recurringIssues,
  filters,
  onFiltersChange,
  searchQuery,
  onSearchQueryChange,
  spamMode,
  onSelectTicket,
  onMoveStatus,
  movingTicketId,
  onOpenIngest,
  onLoadSample,
}) {
  const filteredTickets = tickets.filter((t) => {
    if (!spamMode && filters.category !== 'spam' && t.category === 'spam') {
      return false
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      const hay = [
        t.id,
        t.sender_name,
        t.sender_email,
        t.subject,
        t.summary,
        t.order_id,
        t.account_id,
        t.assigned_team,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  return (
    <div className="space-y-4">
      {/* Cross-Customer Recurring Issues Alert Banner */}
      {!spamMode && Array.isArray(recurringIssues) && recurringIssues.length > 0 && (
        <div className="rounded-xl border border-amber-400/60 bg-amber-500/10 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-amber-200">
            <AlertIcon className="h-4 w-4 text-amber-300" />
            <span className="uppercase tracking-wider">Recurring Issue Clusters Detected</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {recurringIssues.map((cluster, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/40 bg-slate-900/90 px-3 py-1.5 text-xs"
              >
                <span className="font-bold text-white">{cluster.title}</span>
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-200">
                  {cluster.customer_count} customers
                </span>
                <div className="flex flex-wrap gap-1">
                  {(cluster.ticket_ids || []).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectTicket(id)}
                      className="rounded border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30"
                    >
                      #{id}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search sender, order ID, subject..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!spamMode && (
            <select
              aria-label="Filter by category"
              value={filters.category}
              onChange={(e) => onFiltersChange({ ...filters, category: e.target.value })}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="">All Categories</option>
              <option value="bug">Bug Report</option>
              <option value="refund">Refund Request</option>
              <option value="inquiry">General Inquiry</option>
            </select>
          )}

          <select
            aria-label="Filter by urgency"
            value={filters.urgency}
            onChange={(e) => onFiltersChange({ ...filters, urgency: e.target.value })}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            <option value="">All Urgencies</option>
            {Object.entries(URGENCY_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          {!spamMode && (
            <button
              type="button"
              onClick={() => onFiltersChange({ ...filters, overdue: !filters.overdue })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                filters.overdue
                  ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                  : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
              }`}
            >
              Overdue Only
            </button>
          )}

          {(searchQuery.trim() ||
            (!spamMode && filters.category) ||
            filters.urgency ||
            (!spamMode && filters.overdue)) && (
            <button
              type="button"
              onClick={() => {
                onSearchQueryChange('')
                onFiltersChange({ category: '', urgency: '', overdue: false })
              }}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400 hover:text-cyan-200"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {!loading && filteredTickets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 p-12 text-center">
          <h3 className="text-base font-bold text-white">
            {spamMode ? 'No spam emails flagged' : 'No tickets match your current view'}
          </h3>
          <p className="mt-1 text-xs text-slate-300">
            {spamMode
              ? 'Emails classified as Spam will appear here safely away from your action queue.'
              : 'Load the sample inbox or ingest an email to start triaging.'}
          </p>
          {!spamMode && (
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={onLoadSample}
                className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-300"
              >
                Load Sample Inbox
              </button>
              <button
                type="button"
                onClick={onOpenIngest}
                className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                + Ingest Email
              </button>
            </div>
          )}
        </div>
      ) : spamMode ? (
        /* Spam Quarantine Grid */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filteredTickets.map((ticket) => (
            <TicketCard
              key={ticket.id}
              ticket={ticket}
              fetchedAt={fetchedAt}
              onSelect={onSelectTicket}
              onMoveStatus={onMoveStatus}
              movingTicketId={movingTicketId}
            />
          ))}
        </div>
      ) : (
        /* 4-Column Action Board */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_COLUMNS.map((col) => {
            const colTickets = filteredTickets.filter((t) => t.status === col.key)
            return (
              <section
                key={col.key}
                className={`flex max-h-[72vh] flex-col rounded-2xl border border-slate-800 border-t-4 bg-slate-900/55 ${col.accent}`}
              >
                <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                    <h3 className="text-sm font-extrabold tracking-tight text-white">
                      {col.label}
                    </h3>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold ${col.pill}`}
                  >
                    {colTickets.length}
                  </span>
                </header>

                <div className="flex-1 space-y-3 overflow-y-auto p-3">
                  {colTickets.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                      No tickets in {col.label}
                    </div>
                  ) : (
                    colTickets.map((ticket) => (
                      <TicketCard
                        key={ticket.id}
                        ticket={ticket}
                        fetchedAt={fetchedAt}
                        onSelect={onSelectTicket}
                        onMoveStatus={onMoveStatus}
                        movingTicketId={movingTicketId}
                      />
                    ))
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
