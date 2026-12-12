import Countdown from './Countdown'
import {
  CATEGORY_META,
  SENTIMENT_META,
  STATUS_COLUMNS,
  TEAM_META,
  URGENCY_META,
} from '../constants'

export default function TicketCard({
  ticket,
  fetchedAt,
  onSelect,
  onMoveStatus,
  movingTicketId,
}) {
  const category = CATEGORY_META[ticket.category] || CATEGORY_META.inquiry
  const urgency = URGENCY_META[ticket.urgency] || URGENCY_META.medium
  const mood = SENTIMENT_META[ticket.sentiment] || SENTIMENT_META.neutral
  const team = TEAM_META[ticket.assigned_team] || TEAM_META.none

  const currentIdx = STATUS_COLUMNS.findIndex((c) => c.key === ticket.status)
  const nextCol =
    currentIdx >= 0 && currentIdx < STATUS_COLUMNS.length - 1
      ? STATUS_COLUMNS[currentIdx + 1]
      : null

  const confidencePct =
    typeof ticket.confidence === 'number' ? Math.round(ticket.confidence * 100) : null

  return (
    <article
      onClick={() => onSelect(ticket.id)}
      className={`group cursor-pointer rounded-xl border border-slate-800 bg-slate-900/95 p-3.5 shadow-md transition-all hover:-translate-y-0.5 hover:border-cyan-400/60 hover:bg-slate-900 ${urgency.cardBorder}`}
    >
      {/* Top Row: ID + Thread Count + Countdown */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs font-bold text-slate-300">#{ticket.id}</span>
          {ticket.email_count > 1 && (
            <span
              title="Merged follow-up thread"
              className="inline-flex items-center rounded-full border border-indigo-400/60 bg-indigo-500/25 px-2 py-0.5 text-[11px] font-bold text-indigo-100"
            >
              {ticket.email_count} emails
            </span>
          )}
          {ticket.is_escalated && !ticket.is_overdue && (
            <span className="inline-flex items-center rounded-full border border-amber-400/70 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
              Escalated
            </span>
          )}
        </div>
        <Countdown
          deadline={ticket.deadline}
          secondsLeft={ticket.seconds_left}
          isOverdue={ticket.is_overdue}
          isEscalated={ticket.is_escalated}
          status={ticket.status}
          fetchedAt={fetchedAt}
        />
      </div>

      {/* Required 4 Badges: Category, Urgency, Mood, Order ID */}
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${category.badge}`}>
          {category.short}
          {confidencePct !== null ? ` ${confidencePct}%` : ''}
        </span>
        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase ${urgency.badge}`}>
          {urgency.label}
        </span>
        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${mood.badge}`}>
          Mood: {mood.label}
        </span>
        {ticket.order_id && (
          <span className="rounded-md border border-cyan-400/50 bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-200">
            {ticket.order_id}
          </span>
        )}
      </div>

      {/* Subject & Summary */}
      <h4 className="mb-1 line-clamp-1 text-sm font-bold text-white group-hover:text-cyan-200">
        {ticket.subject || '(No subject)'}
      </h4>
      <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-slate-300">
        {ticket.summary || ticket.requested_action}
      </p>

      {/* Footer: Sender, Team & Quick Advance */}
      <div className="flex items-center justify-between gap-2 border-t border-slate-800/90 pt-2.5">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-slate-200">
            {ticket.sender_name || ticket.sender_email}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${team.badge}`}>
              {team.label}
            </span>
            {ticket.account_id && (
              <span className="font-mono text-[10px] text-slate-400">{ticket.account_id}</span>
            )}
          </div>
        </div>

        {nextCol && ticket.category !== 'spam' && (
          <button
            type="button"
            disabled={movingTicketId === ticket.id}
            onClick={(e) => {
              e.stopPropagation()
              onMoveStatus(ticket.id, nextCol.key)
            }}
            className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-100 transition hover:border-cyan-400 hover:bg-cyan-500/20 hover:text-cyan-100 disabled:opacity-50"
          >
            {movingTicketId === ticket.id ? '...' : `→ ${nextCol.label}`}
          </button>
        )}
      </div>
    </article>
  )
}
