import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CATEGORY_META, STATUS_COLUMNS, URGENCY_META } from '../constants'

function mapDistribution(record = {}, metaLookup = {}, fallbackColor = '#38bdf8') {
  return Object.entries(record).map(([key, value]) => ({
    key,
    name: metaLookup[key]?.label || key,
    value,
    color: metaLookup[key]?.chartColor || fallbackColor,
  }))
}

const STATUS_COLORS = {
  new: '#22d3ee',
  draft_ready: '#a78bfa',
  ticket_created: '#fbbf24',
  resolved: '#34d399',
}

export default function DashboardPage({ metrics, recurringIssues, onSelectTicket }) {
  const categoryData = mapDistribution(metrics?.by_category, CATEGORY_META)
  const categoryPieData = categoryData.filter((d) => d.value > 0)
  const urgencyData = mapDistribution(metrics?.by_urgency, URGENCY_META)
  const hasUrgencyData = urgencyData.some((d) => d.value > 0)
  const statusData = STATUS_COLUMNS.map((col) => ({
    name: col.label,
    value: metrics?.by_status?.[col.key] || 0,
    color: STATUS_COLORS[col.key],
  }))

  const tooltipStyle = {
    backgroundColor: '#0f172a',
    borderColor: '#334155',
    borderRadius: '0.75rem',
    color: '#f8fafc',
    fontSize: '12px',
  }

  return (
    <div className="space-y-6">
      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Category Breakdown */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <h3 className="mb-1 text-sm font-bold text-white">Tickets by Category</h3>
          <p className="mb-4 text-xs text-slate-400">Bug, Refund, Inquiry &amp; Spam mix</p>
          <div className="h-60">
            {categoryPieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={categoryPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {categoryPieData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No category data yet
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs">
            {categoryData.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5 text-slate-200">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.name}: <strong className="font-mono">{item.value}</strong>
              </span>
            ))}
          </div>
        </div>

        {/* Urgency Breakdown */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <h3 className="mb-1 text-sm font-bold text-white">Queue by Urgency</h3>
          <p className="mb-4 text-xs text-slate-400">Priority distribution across tickets</p>
          <div className="h-64">
            {hasUrgencyData ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={urgencyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="value" name="Tickets" radius={[6, 6, 0, 0]}>
                    {urgencyData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No urgency data yet
              </div>
            )}
          </div>
        </div>

        {/* Workflow Status */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <h3 className="mb-1 text-sm font-bold text-white">Workflow Pipeline</h3>
          <p className="mb-4 text-xs text-slate-400">New → Draft Ready → Ticket Created → Resolved</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={statusData} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                <YAxis type="category" dataKey="name" stroke="#cbd5e1" fontSize={11} width={92} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" name="Tickets" radius={[0, 6, 6, 0]}>
                  {statusData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recurring Issues Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Recurring Issue Analytics</h3>
            <p className="text-xs text-slate-400">
              Cross-customer bug or outage clusters detected across separate senders
            </p>
          </div>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1 font-mono text-xs font-bold text-cyan-300">
            {recurringIssues?.length || 0} clusters
          </span>
        </div>

        {!recurringIssues || recurringIssues.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
            No multi-customer recurring issue clusters detected yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {recurringIssues.map((cluster, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <h4 className="text-sm font-bold text-white">{cluster.title}</h4>
                  <span className="shrink-0 rounded-md border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 font-mono text-xs font-bold text-amber-200">
                    {cluster.customer_count} customers
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400">Linked tickets:</span>
                  {(cluster.ticket_ids || []).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectTicket(id)}
                      className="rounded border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 font-mono text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
                    >
                      #{id}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
