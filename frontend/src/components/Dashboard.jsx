import { useState, useEffect, useMemo, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LabelList } from 'recharts';
import { Card, CardContent } from './ui/Card';
import { MetricCard } from './MetricCard';
import api from '../api';

// Category-specific colors for consistent mapping
const CATEGORY_COLORS = {
  bug: '#ef4444',      // Red
  refund: '#3b82f6',   // Blue
  inquiry: '#8b5cf6',  // Purple
  spam: '#94a3b8',     // Gray
};

const STATUS_ORDER = ['new', 'draft_ready', 'ticket_created', 'resolved'];
const URGENCY_ORDER = ['critical', 'high', 'medium', 'low'];

const STATUS_LABELS = {
  new: 'New',
  draft_ready: 'Draft Ready',
  ticket_created: 'Ticket Created',
  resolved: 'Resolved',
};

const URGENCY_LABELS = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const CATEGORY_LABELS = {
  bug: 'Bug',
  refund: 'Refund',
  inquiry: 'Inquiry',
  spam: 'Spam',
};

export function Dashboard({ onSelectMetric, onFilterByUrgency, onFilterByCategory, onFilterByStatus }) {
  const [metrics, setMetrics] = useState(null);
  const [recurring, setRecurring] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [metricsRes, recurringRes] = await Promise.all([
        api.getMetrics(),
        api.getRecurringIssues(),
      ]);
      setMetrics(metricsRes.data);
      setRecurring(recurringRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const refreshAfterReconnect = (event) => {
      if (event.detail?.view === 'dashboard') fetchData();
    };
    window.addEventListener('projectk:reconnected', refreshAfterReconnect);
    return () => window.removeEventListener('projectk:reconnected', refreshAfterReconnect);
  }, [fetchData]);

  const categoryData = useMemo(() =>
    metrics?.by_category
      ? Object.entries(metrics.by_category)
          .map(([name, value]) => ({ name: CATEGORY_LABELS[name] || name, value, key: name }))
      : [],
    [metrics]
  );

  const urgencyData = useMemo(() =>
    metrics?.by_urgency
      ? URGENCY_ORDER
          .filter(u => metrics.by_urgency[u])
          .map(name => ({ name: URGENCY_LABELS[name], value: metrics.by_urgency[name], key: name }))
      : [],
    [metrics]
  );

  const statusData = useMemo(() =>
    STATUS_ORDER.map((status) => ({
      name: STATUS_LABELS[status],
      value: metrics?.by_status?.[status] || 0,
      key: status,
    })),
    [metrics]
  );

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-8 w-48 skeleton rounded-lg" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="skeleton h-24 rounded-xl border border-border" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="skeleton h-80 rounded-xl border border-border" />
          <div className="skeleton h-80 rounded-xl border border-border" />
        </div>
        <div className="skeleton h-80 lg:col-span-2 rounded-xl border border-border" />
        <div className="skeleton h-64 rounded-xl border border-border" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="w-16 h-16 mx-auto rounded-full bg-danger-light flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-text mb-1">Failed to load dashboard</h3>
        <p className="text-text-muted">{error}</p>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 overflow-y-auto p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text tracking-tight">Dashboard</h1>
          <p className="text-text-muted mt-1">Real-time overview of your support queue</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-primary-light text-primary-dark text-sm font-medium flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-success animate-pulse-soft" />
            Live
          </span>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard metric="total_tickets" value={metrics?.total_tickets || 0} onClick={() => onSelectMetric?.('total_tickets')} />
        <MetricCard metric="open_tickets" value={metrics?.open_tickets || 0} onClick={() => onSelectMetric?.('open_tickets')} />
        <MetricCard metric="overdue" value={metrics?.overdue || 0} onClick={() => onSelectMetric?.('overdue')} />
        <MetricCard metric="near_breach" value={metrics?.near_breach || 0} onClick={() => onSelectMetric?.('near_breach')} />
        <MetricCard metric="duplicates_blocked" value={metrics?.duplicates_blocked || 0} onClick={() => onSelectMetric?.('duplicates_blocked')} />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Pie Chart */}
        <Card className="h-full">
          <div className="p-5 border-b border-border">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-text">Tickets by Category</h2>
                <p className="mt-1 text-sm text-text-muted">Share of tickets in each category. Click a segment to filter.</p>
              </div>
              <span className="px-2 py-1 rounded-full text-xs font-medium bg-primary-light text-primary-dark">Clickable</span>
            </div>
          </div>
          <CardContent className="p-5">
            <div className="h-72">
              {categoryData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={110}
                      paddingAngle={3}
                      dataKey="value"
                      nameKey="name"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={false}
                      onClick={onFilterByCategory && (({ payload }) => onFilterByCategory(payload.key))}
                      isAnimationActive={true}
                    >
                      {categoryData.map((item) => (
                        <Cell key={`cell-${item.key}`} fill={CATEGORY_COLORS[item.key] || '#64748b'} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => [value, 'tickets']}
                      contentStyle={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-lg)',
                        boxShadow: 'var(--shadow-lg)',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-text-muted">No data</div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Urgency Bar Chart */}
        <Card className="h-full">
          <div className="p-5 border-b border-border">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-text">Tickets by Urgency</h2>
                <p className="mt-1 text-sm text-text-muted">Bar length shows the number of tickets at each urgency level. Click a bar to filter.</p>
              </div>
              <span className="px-2 py-1 rounded-full text-xs font-medium bg-primary-light text-primary-dark">Clickable</span>
            </div>
          </div>
          <CardContent className="p-5">
            <div className="h-72">
              {urgencyData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={urgencyData} layout="vertical"
                    onClick={(event) => {
                      const name = event?.activeLabel || event?.activePayload?.[0]?.payload?.name;
                      if (name) onFilterByUrgency?.(name.toLowerCase());
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                    <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }} label={{ value: 'Number of tickets', position: 'insideBottom', offset: -10, fill: 'var(--color-text-muted)', fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={90} tick={{ fill: 'var(--color-text)', fontSize: 13, fontWeight: 500 }} />
                    <Tooltip
                      formatter={(value) => [value, 'tickets']}
                      contentStyle={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-lg)',
                        boxShadow: 'var(--shadow-lg)',
                      }}
                    />
                    <Bar
                      dataKey="value"
                      radius={[0, 8, 8, 0]}
                      fill="url(#urgencyGradient)"
                      isAnimationActive={true}
                    >
                      <defs>
                        <linearGradient id="urgencyGradient" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#6366f1" />
                          <stop offset="100%" stopColor="#8b5cf6" />
                        </linearGradient>
                      </defs>
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-text-muted">No data</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Status Bar Chart (Full Width) */}
      <Card className="lg:col-span-2">
        <div className="p-5 border-b border-border">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-text">Tickets by Status</h2>
              <p className="mt-1 text-sm text-text-muted">Bar length shows how many tickets are in each workflow status. Click a bar to filter.</p>
            </div>
            <span className="px-2 py-1 rounded-full text-xs font-medium bg-primary-light text-primary-dark">Clickable</span>
          </div>
        </div>
        <CardContent className="p-5">
          <div className="h-72">
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData} layout="vertical" margin={{ right: 28, bottom: 12 }}
                  onClick={(event) => {
                    const name = event?.activeLabel || event?.activePayload?.[0]?.payload?.name;
                    if (name) onFilterByStatus?.(name.toLowerCase().replace(/\s+/g, '_'));
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }} label={{ value: 'Number of tickets', position: 'insideBottom', offset: -10, fill: 'var(--color-text-muted)', fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={130} tick={{ fill: 'var(--color-text)', fontSize: 13, fontWeight: 500 }} />
                  <Tooltip
                    formatter={(value) => [value, 'tickets']}
                    contentStyle={{
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-lg)',
                      boxShadow: 'var(--shadow-lg)',
                    }}
                  />
                  <Bar dataKey="value" radius={[0, 8, 8, 0]} fill="url(#statusGradient)" isAnimationActive={true}>
                    <LabelList dataKey="value" position="right" offset={8} fill="var(--color-text-muted)" fontSize={12} fontWeight={500} />
                    <defs>
                      <linearGradient id="statusGradient" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#10b981" />
                        <stop offset="100%" stopColor="#06b6d4" />
                      </linearGradient>
                    </defs>
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-text-muted">No data</div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Recurring Issues */}
      <Card>
        <div className="p-5 border-b border-border">
          <h2 className="text-lg font-semibold text-text">Recurring Issues</h2>
        </div>
        <CardContent className="p-5">
          <div className="space-y-3 max-h-80 overflow-y-auto">
            {recurring.length > 0 ? (
              recurring.map((issue, idx) => (
                <div key={idx} className="p-4 rounded-xl border border-border bg-surface-hover transition-all hover:border-primary/30 hover:shadow-sm">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-text">{issue.title}</p>
                      <div className="flex items-center gap-3 mt-2 text-sm text-text-muted">
                        <span className="flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                          </svg>
                          {issue.customer_count} customers
                        </span>
                        <span className="font-mono text-primary bg-primary-light px-2 py-0.5 rounded">
                          {issue.ticket_ids.slice(0, 5).join(', ')}{issue.ticket_ids.length > 5 ? '...' : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-text-muted">
                <svg className="w-12 h-12 mx-auto mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p>No recurring issues detected</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
