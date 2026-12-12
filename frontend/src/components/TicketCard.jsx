import { useState } from 'react';
import { MousePointer, MessageSquare, AlertTriangle, Tag, User, Mail, Calendar, GripVertical } from 'lucide-react';
import { cn, formatDate, capitalize, getUrgencyBg, getCategoryBg, getStatusBg, getTeamBg } from '../lib/utils';
import { Countdown } from './Countdown';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

export function TicketCard({ ticket, onClick, onReplyDraft, onSuggestion, isSelected = false, draggable = false, onDragStart, onDragEnd }) {
  const [isGeneratingDraft, setIsGeneratingDraft] = useState(false);
  const [isGeneratingSuggestion, setIsGeneratingSuggestion] = useState(false);
  const [actionError, setActionError] = useState('');
  const [suggestion, setSuggestion] = useState(null);

  const handleReplyDraft = async (event) => {
    event.stopPropagation();
    setActionError('');
    setIsGeneratingDraft(true);
    try {
      await onReplyDraft?.(ticket.id);
    } catch (error) {
      setActionError(error.response?.data?.detail || error.message || 'Could not generate the reply draft.');
    } finally {
      setIsGeneratingDraft(false);
    }
  };

  const handleSuggestion = async (event, action) => {
    event.stopPropagation();
    setActionError('');
    setIsGeneratingSuggestion(true);
    try {
      const response = await onSuggestion?.(ticket.id, action);
      setSuggestion({
        title: capitalize(action.replace('_', ' ')),
        text: response?.data?.text || response?.text || 'No suggestion was returned.',
      });
    } catch (error) {
      setSuggestion({
        title: capitalize(action.replace('_', ' ')),
        text: error.response?.data?.detail || error.message || 'Could not generate the suggestion.',
      });
    } finally {
      setIsGeneratingSuggestion(false);
    }
  };

  const handleDragStartWrapper = (e) => {
    if (draggable) {
      onDragStart?.(e, ticket.id);
    }
  };

  const handleDragEndWrapper = (e) => {
    if (draggable) {
      onDragEnd?.(e);
    }
  };

  const urgencyBorderColors = {
    critical: 'border-l-4 border-red-500',
    high: 'border-l-4 border-orange-500',
    medium: 'border-l-4 border-amber-500',
    low: 'border-l-4 border-green-500',
  };

  return (
    <>
      <div
        onClick={onClick}
        onDragStart={handleDragStartWrapper}
        onDragEnd={handleDragEndWrapper}
        draggable={draggable}
        className={cn(
          'group relative bg-surface rounded-2xl border border-border shadow-sm p-4 transition-all duration-200',
          'hover:shadow-lg hover:border-primary/30 hover:-translate-y-0.5',
          'focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2',
          urgencyBorderColors[ticket.urgency] || '',
          isSelected && 'ring-2 ring-primary border-primary',
          draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        )}
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && onClick()}
        role="button"
        aria-pressed={isSelected}
        aria-grabbed={draggable}
      >
        {draggable && (
          <div className="absolute -top-2 -left-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
            <button
              type="button"
              className="w-7 h-7 rounded-lg bg-white/80 dark:bg-gray-800/80 border border-border shadow-md flex items-center justify-center hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary"
              aria-label="Drag to reorder"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <GripVertical className="w-4 h-4 text-text-muted" />
            </button>
          </div>
        )}
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            {/* Badges Row */}
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <span className={cn('px-2.5 py-1 rounded-lg text-xs font-medium', getCategoryBg(ticket.category))}>
                {capitalize(ticket.category)}
              </span>
              <span className={cn('px-2.5 py-1 rounded-lg text-xs font-medium', getUrgencyBg(ticket.urgency))}>
                {capitalize(ticket.urgency)}
              </span>
              <span className={cn('px-2.5 py-1 rounded-lg text-xs font-medium', getStatusBg(ticket.status))}>
                {capitalize(ticket.status.replace('_', ' '))}
              </span>
              {ticket.assigned_team && ticket.assigned_team !== 'none' && (
                <span className={cn('px-2.5 py-1 rounded-lg text-xs font-medium', getTeamBg(ticket.assigned_team))}>
                  {capitalize(ticket.assigned_team.replace('_', ' '))}
                </span>
              )}
              {ticket.is_overdue && (
                <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-red-50 text-red-700 border border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Overdue
                </span>
              )}
              {ticket.is_escalated && !ticket.is_overdue && (
                <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Escalated
                </span>
              )}
            </div>

            {/* Subject & Summary */}
            <h3 className="font-semibold text-text line-clamp-1 mb-1 group-hover:text-primary transition-colors">
              {ticket.subject || '(no subject)'}
            </h3>
            <p className="text-sm text-text-muted line-clamp-2 mb-3">{ticket.summary || 'No summary available'}</p>

            {/* Metadata */}
            <div className="flex items-center gap-3 text-xs text-text-muted flex-wrap mb-3">
              <span className="flex items-center gap-1">
                <User className="w-3.5 h-3.5" />
                {ticket.sender_name}
              </span>
              <span className="flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                {ticket.sender_email}
              </span>
              <span className="flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                {ticket.email_count || 1} emails
              </span>
              {ticket.order_id && (
                <span className="flex items-center gap-1 bg-primary-light text-primary-dark px-2 py-0.5 rounded-lg">
                  <Tag className="w-3.5 h-3.5" />
                  {ticket.order_id}
                </span>
              )}
              {ticket.account_id && (
                <span className="flex items-center gap-1 bg-purple-50 text-purple-700 px-2 py-0.5 rounded-lg dark:bg-purple-900/30 dark:text-purple-300">
                  <Tag className="w-3.5 h-3.5" />
                  {ticket.account_id}
                </span>
              )}
            </div>

            {/* Footer */}
            <div className="mt-3 flex items-center gap-3 text-xs text-text-muted">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {formatDate(ticket.created_at)}
              </span>
              <Countdown secondsLeft={ticket.seconds_left} isOverdue={ticket.is_overdue} isEscalated={ticket.is_escalated} />
              {ticket.reply_draft && (
                <span className="flex items-center gap-1 bg-purple-50 text-purple-700 px-2 py-0.5 rounded-lg dark:bg-purple-900/30 dark:text-purple-300">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Draft Ready
                </span>
              )}
            </div>
          </div>

          {/* Actions Column */}
          <div className="flex flex-col items-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            {ticket.reply_draft ? (
              <Button size="sm" variant="primary" loading={isGeneratingDraft} onClick={handleReplyDraft} className="w-full justify-center">
                <MessageSquare className="w-4 h-4" />
                Edit Draft
              </Button>
            ) : (
              <Button size="sm" variant="outline" loading={isGeneratingDraft} onClick={handleReplyDraft} className="w-full justify-center">
                <MessageSquare className="w-4 h-4" />
                Generate Draft
              </Button>
            )}
            <div className="flex gap-1">
              {['summarize', 'draft_reply', 'next_action', 'related_emails'].map((action) => (
                <Button
                  key={action}
                  size="icon"
                  variant="ghost"
                  onClick={(e) => handleSuggestion(e, action)}
                  disabled={isGeneratingSuggestion}
                  loading={isGeneratingSuggestion}
                  title={capitalize(action.replace('_', ' '))}
                  aria-label={`${capitalize(action.replace('_', ' '))} for ticket ${ticket.id}`}
                  className="w-9 h-9 rounded-lg"
                >
                  <MousePointer className="w-4 h-4" />
                </Button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {actionError && <p role="alert" className="mt-2 text-xs text-danger">{actionError}</p>}

      {suggestion && (
        <Modal isOpen onClose={() => setSuggestion(null)} title={`${suggestion.title} — Ticket #${ticket.id}`} size="lg">
          <div className="space-y-3">
            <div className="whitespace-pre-wrap rounded-lg border border-border bg-surface-hover p-4 text-sm text-text">{suggestion.text}</div>
            <div className="flex justify-end">
              <Button onClick={() => setSuggestion(null)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}