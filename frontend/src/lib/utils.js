import { clsx } from 'clsx';

export function cn(...inputs) {
  return clsx(inputs);
}

export function formatDate(dateString) {
  if (!dateString) return '—';
  const date = new Date(dateString);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(dateString) {
  if (!dateString) return '—';
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = date - now;
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs <= 0) return 'Overdue';
  if (diffMins < 1) return `${diffSecs}s`;
  if (diffHours < 1) return `${diffMins}m`;
  if (diffDays < 1) return `${diffHours}h ${diffMins % 60}m`;
  return `${diffDays}d ${diffHours % 24}h`;
}

export function getUrgencyColor(urgency) {
  switch (urgency) {
    case 'critical': return 'bg-red-500 text-white';
    case 'high': return 'bg-orange-500 text-white';
    case 'medium': return 'bg-amber-500 text-white';
    case 'low': return 'bg-green-500 text-white';
    default: return 'bg-gray-500 text-white';
  }
}

export function getUrgencyBg(urgency) {
  switch (urgency) {
    case 'critical': return 'bg-red-50 text-red-800 border-red-200 dark:bg-red-900/40 dark:text-red-200 dark:border-red-700';
    case 'high': return 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-900/40 dark:text-orange-200 dark:border-orange-700';
    case 'medium': return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700';
    case 'low': return 'bg-green-50 text-green-800 border-green-200 dark:bg-green-900/40 dark:text-green-200 dark:border-green-700';
    default: return 'bg-gray-50 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700';
  }
}

export function getCategoryColor(category) {
  switch (category) {
    case 'bug': return 'bg-red-500 text-white';
    case 'refund': return 'bg-blue-500 text-white';
    case 'inquiry': return 'bg-purple-500 text-white';
    case 'spam': return 'bg-gray-500 text-white';
    default: return 'bg-gray-500 text-white';
  }
}

export function getCategoryBg(category) {
  switch (category) {
    case 'bug': return 'bg-red-50 text-red-800 border-red-200 dark:bg-red-900/40 dark:text-red-200 dark:border-red-700';
    case 'refund': return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-900/40 dark:text-blue-200 dark:border-blue-700';
    case 'inquiry': return 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-900/40 dark:text-purple-200 dark:border-purple-700';
    case 'spam': return 'bg-gray-100 text-gray-800 border-gray-300 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600';
    default: return 'bg-gray-50 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700';
  }
}

export function getSentimentColor(sentiment) {
  switch (sentiment) {
    case 'angry': return 'text-red-600';
    case 'happy': return 'text-green-600';
    case 'neutral': return 'text-gray-600';
    default: return 'text-gray-600';
  }
}

export function getStatusColor(status) {
  switch (status) {
    case 'new': return 'bg-blue-500 text-white';
    case 'draft_ready': return 'bg-purple-500 text-white';
    case 'ticket_created': return 'bg-amber-500 text-white';
    case 'resolved': return 'bg-green-500 text-white';
    default: return 'bg-gray-500 text-white';
  }
}

export function getStatusBg(status) {
  switch (status) {
    case 'new': return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-900/40 dark:text-blue-200 dark:border-blue-700';
    case 'draft_ready': return 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-900/40 dark:text-purple-200 dark:border-purple-700';
    case 'ticket_created': return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700';
    case 'resolved': return 'bg-green-50 text-green-800 border-green-200 dark:bg-green-900/40 dark:text-green-200 dark:border-green-700';
    default: return 'bg-gray-50 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700';
  }
}

export function getTeamColor(team) {
  switch (team) {
    case 'tech': return 'bg-indigo-500 text-white';
    case 'finance': return 'bg-emerald-500 text-white';
    case 'support': return 'bg-cyan-500 text-white';
    case 'senior_review': return 'bg-rose-500 text-white';
    case 'none': return 'bg-gray-500 text-white';
    default: return 'bg-gray-500 text-white';
  }
}

export function getTeamBg(team) {
  switch (team) {
    case 'tech': return 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-200 dark:border-indigo-700';
    case 'finance': return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-200 dark:border-emerald-700';
    case 'support': return 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-900/40 dark:text-cyan-200 dark:border-cyan-700';
    case 'senior_review': return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-200 dark:border-rose-700';
    case 'none': return 'bg-gray-100 text-gray-800 border-gray-300 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600';
    default: return 'bg-gray-50 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700';
  }
}

export function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}