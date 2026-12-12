import { useEffect, useState } from 'react'
import {
  extractErrorMessage,
  generateReplyDraft,
  getTicketDetail,
  runSuggestion,
  updateTicket,
} from '../api'
import {
  AI_SUGGESTIONS,
  CATEGORY_META,
  SENTIMENT_META,
  STATUS_COLUMNS,
  TEAM_META,
  URGENCY_META,
  formatUtcTimestamp,
} from '../constants'
import Countdown from './Countdown'
import { CloseIcon, SparklesIcon } from './Icons'

export default function TicketDrawer({
  ticketId,
  fetchedAt,
  onClose,
  onTicketUpdated,
  onOpenChatWithTicket,
}) {
  const [ticket, setTicket] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [draft, setDraft] = useState('')
  const [suggestionResult, setSuggestionResult] = useState(null) // { action, text, used_fallback }

  useEffect(() => {
    if (!ticketId) {
      setTicket(null)
      setDraft('')
      setError('')
      setNotice('')
      setSuggestionResult(null)
      return
    }

    let cancelled = false
    setTicket(null)
    setError('')
    setNotice('')
    setSuggestionResult(null)
    setLoading(true)

    getTicketDetail(ticketId)
      .then((data) => {
        if (cancelled) return
        setTicket(data)
        setDraft(data.reply_draft || '')
      })
      .catch((err) => {
        if (cancelled) return
        setError(extractErrorMessage(err, 'Failed to load ticket'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [ticketId])

  useEffect(() => {
    if (!ticketId) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [ticketId, onClose])

  if (!ticketId) return null

  const patchTicket = async (payload, successMsg = 'Ticket updated') => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await updateTicket(ticketId, payload)
      setTicket((prev) => (prev ? { ...prev, ...updated } : updated))
      if (Object.prototype.hasOwnProperty.call(payload, 'reply_draft') && typeof updated.reply_draft === 'string') {
        setDraft(updated.reply_draft)
      }
      setNotice(successMsg)
      onTicketUpdated?.()
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update ticket'))
    } finally {
      setSaving(false)
    }
  }

  const handleGenerateDraft = async () => {
    setAiBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await generateReplyDraft(ticketId)
      const generated = res.text || ''
      setDraft(generated)
      setNotice(
        res.used_fallback
          ? 'Generated reply using safe template fallback (local model offline).'
          : 'AI reply draft generated.',
      )
      const refreshed = await getTicketDetail(ticketId)
      setTicket(refreshed)
      if (refreshed.reply_draft) {
        setDraft(refreshed.reply_draft)
      }
      onTicketUpdated?.()
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to generate reply draft'))
    } finally {
      setAiBusy(false)
    }
  }

  const handleSuggestion = async (action) => {
    setAiBusy(true)
    setError('')
    try {
      const res = await runSuggestion(ticketId, action)
      setSuggestionResult({ action, ...res })
    } catch (err) {
      setError(extractErrorMessage(err, 'AI suggestion failed'))
    } finally {
      setAiBusy(false)
    }
  }

  const moodMeta = ticket ? SENTIMENT_META[ticket.sentiment] || SENTIMENT_META.neutral : null
  const teamMeta = ticket ? TEAM_META[ticket.assigned_team] || TEAM_META.none : null
  const confidencePct =
    ticket && typeof ticket.confidence === 'number' ? Math.round(ticket.confidence * 100) : null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-3xl flex-col border-l border-slate-700 bg-slate-900 shadow-2xl"
      >
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-extrabold text-cyan-300">
                Ticket #{ticketId}
              </span>
              {ticket && (
                <>
                  <Countdown
                    deadline={ticket.deadline}
                    secondsLeft={ticket.seconds_left}
                    isOverdue={ticket.is_overdue}
                    isEscalated={ticket.is_escalated}
                    status={ticket.status}
                    fetchedAt={fetchedAt}
                  />
                  {moodMeta && (
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${moodMeta.badge}`}
                    >
                      Mood: {moodMeta.label}
                    </span>
                  )}
                  {ticket.email_count > 1 && (
                    <span className="rounded-full border border-indigo-400/60 bg-indigo-500/20 px-2 py-0.5 text-xs font-bold text-indigo-100">
                      {ticket.email_count} emails in thread
                    </span>
                  )}
                </>
              )}
            </div>
            <h2 className="mt-1 truncate text-lg font-bold text-white">
              {ticket?.subject || (loading ? 'Loading ticket...' : 'Ticket Details')}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {onOpenChatWithTicket && (
              <button
                type="button"
                onClick={() => onOpenChatWithTicket(ticketId)}
                className="rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                Ask AI about #{ticketId}
              </button>
            )}
            <button
              type="button"
              aria-label="Close ticket drawer"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/70 bg-rose-500/15 p-3 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          {loading && !ticket ? (
            <div className="py-12 text-center text-sm text-slate-300">Loading ticket details...</div>
          ) : ticket ? (
            <>
              {notice && (
                <div className="rounded-xl border border-emerald-500/60 bg-emerald-500/15 p-3 text-xs font-semibold text-emerald-200">
                  {notice}
                </div>
              )}

              {/* Mandatory Status Buttons */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Workflow Action Status
                </div>
                <div className="flex flex-wrap gap-2">
                  {STATUS_COLUMNS.map((col) => {
                    const active = ticket.status === col.key
                    return (
                      <button
                        key={col.key}
                        type="button"
                        disabled={saving || active}
                        onClick={() =>
                          patchTicket({ status: col.key }, `Moved ticket to ${col.label}`)
                        }
                        className={`rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                          active
                            ? 'border-cyan-400 bg-cyan-400 text-slate-950 shadow-sm'
                            : 'border-slate-700 bg-slate-800 text-slate-100 hover:border-cyan-400/70 hover:bg-slate-700'
                        } disabled:cursor-default`}
                      >
                        {col.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Extracted Details & Manual Overrides */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Sender
                  </span>
                  <p className="mt-0.5 text-sm font-bold text-white">{ticket.sender_name || '—'}</p>
                  <p className="text-xs text-slate-300">{ticket.sender_email}</p>
                </div>

                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Order / Account ID
                  </span>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <span className="rounded-md border border-cyan-500/50 bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-cyan-200">
                      Order: {ticket.order_id || 'N/A'}
                    </span>
                    <span className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-slate-200">
                      Account: {ticket.account_id || 'N/A'}
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Issue Summary
                  </span>
                  <p className="mt-1 text-sm text-slate-100">{ticket.summary || '—'}</p>
                </div>

                <div className="sm:col-span-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Requested Action
                  </span>
                  <p className="mt-1 text-sm font-medium text-amber-200">
                    {ticket.requested_action || '—'}
                  </p>
                </div>

                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Classification Confidence &amp; Reason Tags
                  </span>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                      {confidencePct !== null ? `${confidencePct}% confidence` : 'Confidence N/A'}
                    </span>
                    {Array.isArray(ticket.reason_tags) && ticket.reason_tags.length > 0 ? (
                      ticket.reason_tags.map((tag, idx) => (
                        <span
                          key={idx}
                          className="rounded-md border border-fuchsia-500/40 bg-fuchsia-500/15 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-200"
                        >
                          {tag}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400">No reason tags</span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Assigned Team
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${teamMeta.badge}`}
                    >
                      {teamMeta.label}
                    </span>
                    <select
                      aria-label="Change assigned team"
                      disabled={saving}
                      value={ticket.assigned_team}
                      onChange={(e) =>
                        patchTicket({ assigned_team: e.target.value }, 'Assigned team updated')
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-100 focus:border-cyan-400 focus:outline-none"
                    >
                      {Object.entries(TEAM_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Editable Category & Urgency */}
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Correct Category
                  </label>
                  <select
                    disabled={saving}
                    value={ticket.category}
                    onChange={(e) =>
                      patchTicket({ category: e.target.value }, 'Category corrected')
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Correct Urgency
                  </label>
                  <select
                    disabled={saving}
                    value={ticket.urgency}
                    onChange={(e) =>
                      patchTicket({ urgency: e.target.value }, 'Urgency corrected')
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {Object.entries(URGENCY_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Editable Reply Draft & AI Actions */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Editable Reply Draft
                  </span>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={handleGenerateDraft}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-indigo-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-110 disabled:opacity-50"
                  >
                    <SparklesIcon className="w-3.5 h-3.5" />
                    {aiBusy ? 'Working...' : 'Generate AI Reply'}
                  </button>
                </div>

                <textarea
                  rows={5}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write or generate a reply draft grounded in this thread..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {AI_SUGGESTIONS.map((item) => (
                      <button
                        key={item.action}
                        type="button"
                        disabled={aiBusy}
                        onClick={() => handleSuggestion(item.action)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:border-cyan-400 hover:text-cyan-200 disabled:opacity-50"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => patchTicket({ reply_draft: draft }, 'Reply draft saved')}
                    className="rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-4 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Draft'}
                  </button>
                </div>

                {suggestionResult && (
                  <div className="mt-3 rounded-xl border border-indigo-400/50 bg-indigo-500/10 p-3 text-xs text-slate-100">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-bold uppercase tracking-wider text-indigo-200">
                        AI Suggestion: {suggestionResult.action.replace('_', ' ')}
                        {suggestionResult.used_fallback ? ' (fallback)' : ''}
                      </span>
                      {suggestionResult.action === 'draft_reply' && (
                        <button
                          type="button"
                          onClick={() => setDraft(suggestionResult.text)}
                          className="rounded border border-indigo-400/60 bg-indigo-500/25 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-indigo-500/40"
                        >
                          Use as Draft
                        </button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed text-slate-200">
                      {suggestionResult.text}
                    </p>
                  </div>
                )}
              </div>

              {/* Chronological Email Thread History */}
              <div>
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Merged Email Thread ({ticket.emails?.length || 0})
                </h3>
                <div className="space-y-3">
                  {(ticket.emails || []).map((email, index) => (
                    <div
                      key={email.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/75 p-4"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                            #{index + 1}
                          </span>
                          <span className="text-xs font-bold text-white">
                            {email.sender_name || email.sender_email}
                          </span>
                          <span className="text-xs text-slate-400">&lt;{email.sender_email}&gt;</span>
                          {email.is_duplicate && (
                            <span className="rounded border border-amber-400/70 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              Duplicate
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">
                          {formatUtcTimestamp(email.received_at)}
                        </span>
                      </div>
                      <div className="mb-1.5 text-xs font-semibold text-cyan-200">
                        {email.subject}
                      </div>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-200">
                        {email.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
