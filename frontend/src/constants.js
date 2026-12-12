export const STATUS_COLUMNS = [
  {
    key: 'new',
    label: 'New',
    accent: 'border-t-cyan-400',
    dot: 'bg-cyan-400',
    pill: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/50',
  },
  {
    key: 'draft_ready',
    label: 'Draft Ready',
    accent: 'border-t-violet-400',
    dot: 'bg-violet-400',
    pill: 'bg-violet-500/15 text-violet-200 border-violet-500/50',
  },
  {
    key: 'ticket_created',
    label: 'Ticket Created',
    accent: 'border-t-amber-400',
    dot: 'bg-amber-400',
    pill: 'bg-amber-500/15 text-amber-200 border-amber-500/50',
  },
  {
    key: 'resolved',
    label: 'Resolved',
    accent: 'border-t-emerald-400',
    dot: 'bg-emerald-400',
    pill: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/50',
  },
]

export const CATEGORY_META = {
  bug: {
    label: 'Bug Report',
    short: 'Bug',
    badge: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/60',
    chartColor: '#e879f9',
  },
  refund: {
    label: 'Refund Request',
    short: 'Refund',
    badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/60',
    chartColor: '#34d399',
  },
  inquiry: {
    label: 'General Inquiry',
    short: 'Inquiry',
    badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60',
    chartColor: '#22d3ee',
  },
  spam: {
    label: 'Spam',
    short: 'Spam',
    badge: 'bg-zinc-700/80 text-zinc-200 border-zinc-500',
    chartColor: '#a1a1aa',
  },
}

export const URGENCY_META = {
  critical: {
    label: 'Critical',
    badge: 'bg-rose-500/25 text-rose-100 border-rose-400/80',
    cardBorder: 'border-l-4 border-l-rose-500',
    chartColor: '#f43f5e',
  },
  high: {
    label: 'High',
    badge: 'bg-amber-500/25 text-amber-100 border-amber-400/80',
    cardBorder: 'border-l-4 border-l-amber-400',
    chartColor: '#fbbf24',
  },
  medium: {
    label: 'Medium',
    badge: 'bg-sky-500/20 text-sky-100 border-sky-400/70',
    cardBorder: 'border-l-4 border-l-sky-400',
    chartColor: '#38bdf8',
  },
  low: {
    label: 'Low',
    badge: 'bg-slate-700/70 text-slate-200 border-slate-500/70',
    cardBorder: 'border-l-4 border-l-slate-600',
    chartColor: '#94a3b8',
  },
}

export const SENTIMENT_META = {
  angry: {
    label: 'Angry',
    badge: 'bg-red-500/20 text-red-200 border-red-400/60',
  },
  neutral: {
    label: 'Neutral',
    badge: 'bg-slate-700/70 text-slate-200 border-slate-500/70',
  },
  happy: {
    label: 'Happy',
    badge: 'bg-lime-500/20 text-lime-200 border-lime-400/60',
  },
}

export const TEAM_META = {
  tech: { label: 'Tech', badge: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/60' },
  finance: { label: 'Finance', badge: 'bg-teal-500/20 text-teal-200 border-teal-400/60' },
  support: { label: 'Support', badge: 'bg-blue-500/20 text-blue-200 border-blue-400/60' },
  senior_review: {
    label: 'Senior Review',
    badge: 'bg-orange-500/25 text-orange-100 border-orange-400/75',
  },
  none: { label: 'None', badge: 'bg-slate-800 text-slate-300 border-slate-600' },
}

export const AI_SUGGESTIONS = [
  { action: 'summarize', label: 'Summarize Thread' },
  { action: 'draft_reply', label: 'Draft Reply' },
  { action: 'next_action', label: 'Next Action' },
  { action: 'related_emails', label: 'Related Emails' },
]

export function formatUtcTimestamp(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
