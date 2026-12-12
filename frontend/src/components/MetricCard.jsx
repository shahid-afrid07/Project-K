import { cn } from '../lib/utils';
import { AlertTriangle, Users, Clock, CheckCircle, FileText, TrendingUp, TrendingDown } from 'lucide-react';

const METRIC_CONFIG = {
  total_tickets: { label: 'Total Tickets', description: 'All support tickets received', icon: FileText, color: 'primary', gradient: 'from-primary to-purple-600' },
  open_tickets: { label: 'Open Tickets', description: 'Tickets not yet resolved', icon: Users, color: 'blue', gradient: 'from-blue-500 to-cyan-500' },
  overdue: { label: 'Overdue Tickets', description: 'Tickets past their SLA deadline', icon: AlertTriangle, color: 'red', gradient: 'from-red-500 to-rose-500' },
  near_breach: { label: 'Near SLA Breach', description: 'Tickets nearing their SLA deadline', icon: Clock, color: 'orange', gradient: 'from-amber-500 to-orange-500' },
  duplicates_blocked: { label: 'Duplicates Blocked', description: 'Repeated emails kept out of new tickets', icon: CheckCircle, color: 'green', gradient: 'from-emerald-500 to-teal-500' },
};

const ICON_BG = {
  primary: 'bg-primary-light dark:bg-primary-dark/30',
  blue: 'bg-blue-50 dark:bg-blue-900/30',
  red: 'bg-red-50 dark:bg-red-900/30',
  orange: 'bg-amber-50 dark:bg-amber-900/30',
  green: 'bg-emerald-50 dark:bg-emerald-900/30',
};

const ICON_COLOR = {
  primary: 'text-primary dark:text-primary-light',
  blue: 'text-blue-600 dark:text-blue-400',
  red: 'text-red-600 dark:text-red-400',
  orange: 'text-amber-600 dark:text-amber-400',
  green: 'text-emerald-600 dark:text-emerald-400',
};

export function MetricCard({ metric, value, previousValue, onClick }) {
  const config = METRIC_CONFIG[metric] || { label: metric, icon: FileText, color: 'primary', gradient: 'from-primary to-purple-600' };
  const Icon = config.icon;

  let trend = null;
  if (previousValue !== undefined && previousValue !== null && previousValue !== 0) {
    if (value > previousValue) trend = 'up';
    else if (value < previousValue) trend = 'down';
    else trend = 'neutral';
  }

  const trendPercent = previousValue && previousValue !== 0
    ? Math.abs(((value - previousValue) / previousValue) * 100).toFixed(1)
    : null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open ${config.label.toLowerCase()} emails`}
      className="w-full rounded-2xl border border-border bg-surface p-5 text-left shadow-sm transition-all duration-200 hover:shadow-lg hover:border-primary/30 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 group"
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0 pr-4">
          <p className="text-sm font-medium text-text-muted">{config.label}</p>
          <p className="text-3xl font-bold text-text mt-1 tabular-nums">{value.toLocaleString()}</p>
          {config.description && <p className="mt-1 text-xs leading-5 text-text-muted">{config.description}</p>}
          <span className="mt-3 block text-xs font-medium text-primary group-hover:underline transition-colors">View related emails →</span>
          {trend && trendPercent && (
            <div className="flex items-center gap-1.5 mt-3 text-sm">
              {trend === 'up' ? (
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              ) : (
                <TrendingDown className="w-4 h-4 text-red-600" />
              )}
              <span className={cn('font-medium', trend === 'up' ? 'text-emerald-600' : 'text-red-600')}>
                {trend === 'up' ? '+' : '-'}{trendPercent}%
              </span>
              <span className="text-text-muted">vs last period</span>
            </div>
          )}
        </div>
        <div className={cn('w-13 h-13 rounded-xl flex items-center justify-center', ICON_BG[config.color])}>
          <Icon className={cn('w-7 h-7', ICON_COLOR[config.color])} />
        </div>
      </div>

      {/* Subtle gradient accent line at bottom */}
      <div className="mt-4 -mx-5 -mb-5 h-1 rounded-b-2xl bg-gradient-to-r" style={{ background: `var(--color-${config.color}-gradient, ${config.gradient})` }} />
    </button>
  );
}