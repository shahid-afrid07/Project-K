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
    case 'critical': return 'bg-red-50 text-red-700 border-red-200';
    case 'high': return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'medium': return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'low': return 'bg-green-50 text-green-700 border-green-200';
    default: return 'bg-gray-50 text-gray-700 border-gray-200';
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
    case 'bug': return 'bg-red-50 text-red-700 border-red-200';
    case 'refund': return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'inquiry': return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'spam': return 'bg-gray-50 text-gray-700 border-gray-200';
    default: return 'bg-gray-50 text-gray-700 border-gray-200';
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
    case 'new': return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'draft_ready': return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'ticket_created': return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'resolved': return 'bg-green-50 text-green-700 border-green-200';
    default: return 'bg-gray-50 text-gray-700 border-gray-200';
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

export function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}