import { cn } from '../lib/utils';
import { AlertTriangle, Users, Clock, CheckCircle, FileText } from 'lucide-react';

const METRIC_CONFIG = {
  total_tickets: { label: 'Total Tickets', description: 'All support tickets received', icon: FileText, color: 'primary', trend: null },
  open_tickets: { label: 'Open Tickets', description: 'Tickets not yet resolved', icon: Users, color: 'blue', trend: 'up' },
  overdue: { label: 'Overdue Tickets', description: 'Tickets past their SLA deadline', icon: AlertTriangle, color: 'red', trend: 'down' },
  near_breach: { label: 'Near SLA Breach', description: 'Tickets nearing their SLA deadline', icon: Clock, color: 'orange', trend: 'down' },
  duplicates_blocked: { label: 'Duplicate Emails Blocked', description: 'Repeated emails kept out of new tickets', icon: CheckCircle, color: 'green', trend: 'up' },
};

export function MetricCard({ metric, value, previousValue, onClick }) {
  const config = METRIC_CONFIG[metric] || { label: metric, icon: FileText, color: 'primary' };
  const Icon = config.icon;

  const colors = {
    primary: 'bg-primary-light text-primary-dark border-primary/20',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    orange: 'bg-orange-50 text-orange-700 border-orange-200',
    green: 'bg-green-50 text-green-700 border-green-200',
  };

  const trendColors = {
    up: 'text-green-600',
    down: 'text-red-600',
    neutral: 'text-gray-500',
  };

  let trend = null;
  if (previousValue !== undefined && previousValue !== null) {
    if (value > previousValue) trend = 'up';
    else if (value < previousValue) trend = 'down';
    else trend = 'neutral';
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open ${config.label.toLowerCase()} emails`}
      className="w-full rounded-xl border border-border bg-surface p-5 text-left shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-text-muted">{config.label}</p>
          <p className="text-3xl font-bold text-text mt-1">{value.toLocaleString()}</p>
          {config.description && <p className="mt-1 text-xs leading-5 text-text-muted">{config.description}</p>}
          <span className="mt-2 block text-xs font-medium text-primary">View related emails →</span>
          {trend && (
            <div className="flex items-center gap-1 mt-2 text-sm">
              <span className={cn('font-medium', trendColors[trend])}>
                {trend === 'up' ? '+' : ''}{previousValue !== 0 ? (((value - previousValue) / previousValue) * 100).toFixed(1) : 'N/A'}%
              </span>
              <span className="text-text-muted">vs last period</span>
            </div>
          )}
        </div>
        <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', colors[config.color])}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </button>
  );
}
