import { useEffect, useState } from 'react'
import { ClockIcon } from './Icons'

function formatDuration(totalSeconds) {
  const abs = Math.abs(Math.floor(totalSeconds))
  const hours = Math.floor(abs / 3600)
  const minutes = Math.floor((abs % 3600) / 60)
  const seconds = abs % 60
  const pad = (n) => String(n).padStart(2, '0')
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    const remHours = hours % 24
    return `${days}d ${pad(remHours)}h ${pad(minutes)}m`
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}

export default function Countdown({
  deadline,
  secondsLeft,
  isOverdue,
  isEscalated,
  status,
  fetchedAt,
}) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (status === 'resolved' || (!deadline && secondsLeft == null)) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [deadline, secondsLeft, status])

  if (status === 'resolved') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${
          isOverdue
            ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
            : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
        }`}
      >
        <ClockIcon className="w-3.5 h-3.5" />
        {isOverdue ? 'Resolved (Late)' : 'SLA Met'}
      </span>
    )
  }

  if (!deadline && secondsLeft == null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-xs font-medium text-slate-300">
        <ClockIcon className="w-3.5 h-3.5" />
        No SLA
      </span>
    )
  }

  let remaining
  if (typeof secondsLeft === 'number' && fetchedAt) {
    const elapsedSinceFetch = Math.floor((now - fetchedAt) / 1000)
    remaining = secondsLeft - elapsedSinceFetch
  } else {
    remaining = Math.floor((Date.parse(deadline) - now) / 1000)
  }

  const overdueNow = isOverdue || remaining <= 0

  if (overdueNow) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-400/80 bg-rose-600/30 px-2 py-0.5 text-xs font-bold tracking-wide text-rose-100 shadow-sm shadow-rose-950/50">
        <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
        OVERDUE {remaining < 0 ? `-${formatDuration(remaining)}` : ''}
      </span>
    )
  }

  if (isEscalated) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/80 bg-amber-500/25 px-2 py-0.5 font-mono text-xs font-bold text-amber-100">
        <ClockIcon className="w-3.5 h-3.5 text-amber-300" />
        {formatDuration(remaining)} · ESCALATED
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-cyan-200">
      <ClockIcon className="w-3.5 h-3.5 text-cyan-300" />
      {formatDuration(remaining)}
    </span>
  )
}
