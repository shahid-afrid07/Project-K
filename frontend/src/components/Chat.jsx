import { useEffect, useRef, useState } from 'react'
import { extractErrorMessage, sendChatQuestion } from '../api'
import { ChatIcon, CloseIcon } from './Icons'

export default function Chat({ isOpen, onToggle, activeTicketId, onSelectTicket }) {
  const [question, setQuestion] = useState('')
  const [scopeToTicket, setScopeToTicket] = useState(true)
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef(null)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Ask anything about your support queue, overdue tickets, or a specific ticket.',
      ticketIds: [],
    },
  ])

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isOpen, loading])

  const handleAsk = async (e) => {
    e.preventDefault()
    const trimmed = question.trim()
    if (!trimmed || loading) return

    const ticketScope = activeTicketId && scopeToTicket ? activeTicketId : null
    setMessages((prev) => [...prev, { role: 'user', text: trimmed, ticketIds: [] }])
    setQuestion('')
    setLoading(true)

    try {
      const res = await sendChatQuestion(trimmed, ticketScope)
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          ticketIds: Array.isArray(res.ticket_ids) ? res.ticket_ids : [],
        },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: extractErrorMessage(err, 'Could not reach AI assistant'),
          ticketIds: [],
          isError: true,
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full border border-cyan-400/70 bg-slate-900 px-4 py-3 text-xs font-extrabold text-cyan-200 shadow-xl shadow-cyan-950/50 transition hover:bg-cyan-400 hover:text-slate-950"
      >
        <ChatIcon className="w-4 h-4" />
        AI Assistant
      </button>
    )
  }

  return (
    <div className="fixed right-5 bottom-5 z-40 flex h-[460px] w-[360px] max-w-[calc(100vw-2rem)] flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-white">Project K AI Chat</h3>
          <p className="text-[11px] text-slate-400">Grounded in database tickets</p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      </div>

      {activeTicketId && (
        <label className="flex items-center gap-2 border-b border-slate-800 bg-slate-950/60 px-4 py-2 text-[11px] font-semibold text-cyan-200">
          <input
            type="checkbox"
            checked={scopeToTicket}
            onChange={(e) => setScopeToTicket(e.target.checked)}
            className="accent-cyan-400"
          />
          Focus on Ticket #{activeTicketId}
        </label>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
              m.role === 'user'
                ? 'ml-8 bg-cyan-400 font-semibold text-slate-950'
                : m.isError
                  ? 'mr-6 border border-rose-500/60 bg-rose-500/15 text-rose-200'
                  : 'mr-6 border border-slate-800 bg-slate-950 text-slate-100'
            }`}
          >
            <p className="whitespace-pre-wrap">{m.text}</p>
            {m.ticketIds?.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {m.ticketIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTicket?.(id)}
                    className="rounded border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    Ticket #{id}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && <div className="text-xs text-slate-400">Thinking...</div>}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleAsk} className="flex gap-2 border-t border-slate-800 p-3">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. Which refunds are overdue?"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-cyan-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  )
}
