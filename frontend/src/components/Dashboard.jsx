import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LabelList } from 'recharts';
import { Card, CardContent } from './ui/Card';
import { MetricCard } from './MetricCard';
import api from '../api';

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
const STATUS_ORDER = ['new', 'draft_ready', 'ticket_created', 'resolved'];
const URGENCY_ORDER = ['critical', 'high', 'medium', 'low'];

export function Dashboard({ onSelectMetric, onFilterByUrgency, onFilterByCategory, onFilterByStatus }) {
  const [metrics, setMetrics] = useState(null);
  const [recurring, setRecurring] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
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
    };

    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="bg-surface rounded-xl border border-border p-5 h-24" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface rounded-xl border border-border p-5 h-80" />
          <div className="bg-surface rounded-xl border border-border p-5 h-80" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12 text-red-600">
        <p>Failed to load dashboard: {error}</p>
      </div>
    );
  }

  const categoryData = metrics?.by_category ? Object.entries(metrics.by_category).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value })) : [];

  // Order urgency data: critical, high, medium, low
  const urgencyData = metrics?.by_urgency
    ? URGENCY_ORDER
        .filter(u => metrics.by_urgency[u])
        .map(name => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value: metrics.by_urgency[name] }))
    : [];

  const statusData = STATUS_ORDER.map((status) => ({
    name: status.replace('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
    value: metrics?.by_status?.[status] || 0,
  }));

  return (
    <div className="h-full min-h-0 overflow-y-auto p-4 lg:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text">Dashboard</h1>
          <p className="text-text-muted">Real-time overview of your support queue</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard metric="total_tickets" value={metrics?.total_tickets || 0} onClick={() => onSelectMetric?.('total_tickets')} />
        <MetricCard metric="open_tickets" value={metrics?.open_tickets || 0} onClick={() => onSelectMetric?.('open_tickets')} />
        <MetricCard metric="overdue" value={metrics?.overdue || 0} onClick={() => onSelectMetric?.('overdue')} />
        <MetricCard metric="near_breach" value={metrics?.near_breach || 0} onClick={() => onSelectMetric?.('near_breach')} />
        <MetricCard metric="duplicates_blocked" value={metrics?.duplicates_blocked || 0} onClick={() => onSelectMetric?.('duplicates_blocked')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <div className="p-4 border-b border-border">
            <h2 className="text-lg font-semibold text-text">Tickets by Category</h2>
            <p className="mt-1 text-sm text-text-muted">Share of tickets in each category. Click a segment to filter.</p>
          </div>
          <CardContent className="p-4">
            <div className="h-64">
              {categoryData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                      dataKey="value"
                      nameKey="name"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={false}
                      onClick={onFilterByCategory && (({ name }) => onFilterByCategory(name.toLowerCase()))}
                      isAnimationActive={false}
                    >
                      {categoryData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => [value, 'tickets']} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-text-muted">No data</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <div className="p-4 border-b border-border">
            <h2 className="text-lg font-semibold text-text">Tickets by Urgency</h2>
            <p className="mt-1 text-sm text-text-muted">Bar length shows the number of tickets at each urgency level. Click a bar to filter.</p>
          </div>
          <CardContent className="p-4">
            <div className="h-64">
              {urgencyData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={urgencyData} layout="vertical"
                    onClick={(event) => {
                      const name = event?.activeLabel || event?.activePayload?.[0]?.payload?.name;
                      if (name) onFilterByUrgency?.(name.toLowerCase());
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" axisLine={false} tickLine={false} label={{ value: 'Number of tickets', position: 'insideBottom', offset: -5 }} />
                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={80} />
                    <Tooltip formatter={(value) => [value, 'tickets']} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} fill="#6366f1" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-text-muted">No data</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <div className="p-4 border-b border-border">
            <h2 className="text-lg font-semibold text-text">Tickets by Status</h2>
            <p className="mt-1 text-sm text-text-muted">Bar length shows how many tickets are in each workflow status. Click a bar to filter.</p>
          </div>
          <CardContent className="p-4">
            <div className="h-64">
              {statusData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusData} layout="vertical" margin={{ right: 28, bottom: 12 }}
                    onClick={(event) => {
                      const name = event?.activeLabel || event?.activePayload?.[0]?.payload?.name;
                      if (name) onFilterByStatus?.(name.toLowerCase().replace(/\s+/g, '_'));
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" axisLine={false} tickLine={false} label={{ value: 'Number of tickets', position: 'insideBottom', offset: -5 }} />
                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={120} />
                    <Tooltip formatter={(value) => [value, 'tickets']} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} fill="#10b981" isAnimationActive={false}>
                      <LabelList dataKey="value" position="right" fill="#334155" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-text-muted">No data</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <div className="p-4 border-b border-border">
            <h2 className="text-lg font-semibold text-text">Recurring Issues</h2>
          </div>
          <CardContent className="p-4">
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {recurring.length > 0 ? (
                recurring.map((issue, idx) => (
                  <div key={idx} className="p-3 bg-gray-50 rounded-lg border border-border">
                    <p className="font-medium text-text">{issue.title}</p>
                    <div className="flex items-center gap-2 mt-1 text-sm text-text-muted">
                      <span>{issue.customer_count} customers</span>
                      <span className="text-primary font-mono">{issue.ticket_ids.slice(0, 5).join(', ')}{issue.ticket_ids.length > 5 ? '...' : ''}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-text-muted">No recurring issues detected</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
