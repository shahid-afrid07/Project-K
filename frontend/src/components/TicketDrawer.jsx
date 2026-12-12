import { useState } from 'react';
import { X, MessageSquare, Bot, Copy, Edit } from 'lucide-react';
import { cn, formatDate, formatRelativeTime, getSentimentColor, capitalize } from '../lib/utils';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Card } from './ui/Card';
import { Textarea, Select } from './ui/Input';
import { Modal } from './ui/Modal';
import { Countdown } from './Countdown';

const STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'draft_ready', label: 'Draft Ready' },
  { value: 'ticket_created', label: 'Ticket Created' },
  { value: 'resolved', label: 'Resolved' },
];

const CATEGORY_OPTIONS = [
  { value: 'bug', label: 'Bug' },
  { value: 'refund', label: 'Refund' },
  { value: 'inquiry', label: 'Inquiry' },
  { value: 'spam', label: 'Spam' },
];

const URGENCY_OPTIONS = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const TEAM_OPTIONS = [
  { value: 'tech', label: 'Tech' },
  { value: 'finance', label: 'Finance' },
  { value: 'support', label: 'Support' },
  { value: 'senior_review', label: 'Senior Review' },
  { value: 'none', label: 'None' },
];

export function TicketDrawer({ ticket, onClose, onUpdate, onReplyDraft, onSuggestion, onChat }) {
  const [activeTab, setActiveTab] = useState('details');
  const [replyDraft, setReplyDraft] = useState(ticket.reply_draft || '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [actionError, setActionError] = useState('');
  const [suggestionResult, setSuggestionResult] = useState(null);
  const [showSuggestionModal, setShowSuggestionModal] = useState(false);
  const [editingDraft, setEditingDraft] = useState(false);

  const handleReplyDraft = async () => {
    setActionError('');
    setIsGenerating(true);
    try {
      const response = await onReplyDraft(ticket.id);
      setReplyDraft(response?.data?.text || response?.text || ticket.reply_draft || '');
    } catch (error) {
      setActionError(error.response?.data?.detail || error.message || 'Could not generate the reply draft.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSuggestion = async (action) => {
    setActionError('');
    setIsGenerating(true);
    try {
      const response = await onSuggestion(ticket.id, action);
      setSuggestionResult(response?.data?.text || response?.text || 'No suggestion was returned.');
      setShowSuggestionModal(true);
    } catch (error) {
      setSuggestionResult(error.response?.data?.detail || error.message || 'Could not generate the suggestion.');
      setShowSuggestionModal(true);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUpdate = async (updates) => {
    setActionError('');
    try {
      await onUpdate(ticket.id, updates);
      return true;
    } catch (error) {
      setActionError(error.response?.data?.detail || error.message || 'Could not save ticket changes.');
      return false;
    }
  };

  const handleSaveDraft = async () => {
    if (await handleUpdate({ reply_draft: replyDraft })) setEditingDraft(false);
  };

  if (!ticket) return null;

  const urgencyColors = {
    critical: 'bg-red-500',
    high: 'bg-orange-500',
    medium: 'bg-amber-500',
    low: 'bg-green-500',
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />

      <div className="relative flex-1 flex flex-col bg-surface max-w-4xl w-full mx-auto shadow-xl">
        <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-surface z-10">
          <div className="flex items-center gap-3">
            <div className={cn('w-2 h-8 rounded-full', urgencyColors[ticket.urgency] || 'bg-gray-500')} />
            <div>
              <h2 className="font-semibold text-text line-clamp-1">{ticket.subject || '(no subject)'}</h2>
              <p className="text-sm text-text-muted">Ticket #{ticket.id} • {capitalize(ticket.category)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setActiveTab('details')}>
              Details
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setActiveTab('emails')}>
              Emails ({ticket.email_count})
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setActiveTab('activity')}>
              Activity
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-4">
          {activeTab === 'details' && (
            <div className="space-y-4">
              <Card padding="p-4">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <Badge variant="primary">{capitalize(ticket.category)}</Badge>
                  <Badge variant={['critical', 'high'].includes(ticket.urgency) ? 'danger' : ticket.urgency === 'medium' ? 'warning' : 'success'}>
                    {capitalize(ticket.urgency)}
                  </Badge>
                  <Badge variant="outline">{capitalize(ticket.status.replace('_', ' '))}</Badge>
                  <Badge variant="outline">{capitalize(ticket.assigned_team?.replace('_', ' ') || 'None')}</Badge>
                  {ticket.is_overdue && <Badge variant="danger">Overdue</Badge>}
                  {ticket.is_escalated && !ticket.is_overdue && <Badge variant="warning">Escalated</Badge>}
                  <Countdown secondsLeft={ticket.seconds_left} isOverdue={ticket.is_overdue} isEscalated={ticket.is_escalated} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-text-muted">Confidence</p>
                    <p className="font-medium text-text">{(ticket.confidence * 100).toFixed(0)}%</p>
                  </div>
                  <div>
                    <p className="text-text-muted">Sentiment</p>
                    <p className={cn('font-medium capitalize', getSentimentColor(ticket.sentiment))}>
                      {ticket.sentiment}
                    </p>
                  </div>
                  <div>
                    <p className="text-text-muted">Order ID</p>
                    <p className="font-medium text-text">{ticket.order_id || '—'}</p>
                  </div>
                  <div>
                    <p className="text-text-muted">Account ID</p>
                    <p className="font-medium text-text">{ticket.account_id || '—'}</p>
                  </div>
                  <div>
                    <p className="text-text-muted">Created</p>
                    <p className="font-medium text-text">{formatDate(ticket.created_at)}</p>
                  </div>
                  <div>
                    <p className="text-text-muted">Deadline</p>
                    <p className={cn('font-medium', ticket.is_overdue ? 'text-danger' : 'text-text')}>
                      {ticket.deadline ? formatDate(ticket.deadline) : 'No deadline'}
                    </p>
                  </div>
                </div>
              </Card>

              <Card padding="p-4">
                <h3 className="font-medium text-text mb-3">Customer Info</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-text-muted">Name</p>
                    <p className="font-medium text-text">{ticket.sender_name}</p>
                  </div>
                  <div>
                    <p className="text-text-muted">Email</p>
                    <p className="font-medium text-text">{ticket.sender_email}</p>
                  </div>
                </div>
              </Card>

              <Card padding="p-4">
                <h3 className="font-medium text-text mb-3">Summary & Action</h3>
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-text-muted">Summary</p>
                    <p className="font-medium text-text">{ticket.summary || '—'}</p>
                  </div>
                  <div>
                    <p className="text-text-muted">Requested Action</p>
                    <p className="font-medium text-text capitalize">{ticket.requested_action.toLowerCase()}</p>
                  </div>
                  <div>
                    <p className="text-text-muted">Reason Tags</p>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {ticket.reason_tags?.length ? (
                        ticket.reason_tags.map((tag, i) => (
                          <Badge key={i} variant="outline">{tag}</Badge>
                        ))
                      ) : (
                        <span className="text-text-muted">None</span>
                      )}
                    </div>
                  </div>
                </div>
              </Card>

              <Card padding="p-4">
                <h3 className="font-medium text-text mb-3">Reply Draft</h3>
                {editingDraft ? (
                  <div className="space-y-3">
                    <Textarea
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      rows={4}
                      placeholder="Edit reply draft..."
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={handleSaveDraft}>Save Draft</Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditingDraft(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : ticket.reply_draft ? (
                  <div className="space-y-3">
                    <div className="bg-gray-50 p-4 rounded-lg border border-border">
                      <p className="text-text whitespace-pre-wrap">{ticket.reply_draft}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setEditingDraft(true)}>
                        <Edit className="w-4 h-4 mr-1" />
                        Edit
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(ticket.reply_draft)}>
                        <Copy className="w-4 h-4 mr-1" />
                        Copy
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-text-muted">No draft generated yet</p>
                    <Button onClick={handleReplyDraft} disabled={isGenerating} loading={isGenerating}>
                      <MessageSquare className="w-4 h-4 mr-1" />
                      Generate Reply Draft
                    </Button>
                  </div>
                )}
                {actionError && <p role="alert" className="mt-3 text-sm text-danger">{actionError}</p>}
              </Card>

              <Card padding="p-4">
                <h3 className="font-medium text-text mb-3">Quick Actions</h3>
                <div className="flex flex-wrap gap-2">
                  {onChat && (
                    <Button size="sm" variant="outline" onClick={() => onChat(ticket.id)}>
                      <Bot className="w-4 h-4 mr-1" />
                      Ask AI about ticket
                    </Button>
                  )}
                  {['summarize', 'draft_reply', 'next_action', 'related_emails'].map((action) => (
                    <Button
                      key={action}
                      size="sm"
                      variant="outline"
                      onClick={() => handleSuggestion(action)}
                      disabled={isGenerating}
                      loading={isGenerating}
                    >
                      <Bot className="w-4 h-4 mr-1" />
                      {capitalize(action.replace('_', ' '))}
                    </Button>
                  ))}
                </div>
              </Card>

              <Card padding="p-4">
                <h3 className="font-medium text-text mb-3">Edit Ticket</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Select
                    value={ticket.status}
                    onChange={(e) => handleUpdate({ status: e.target.value })}
                    options={STATUS_OPTIONS}
                  />
                  <Select
                    value={ticket.category}
                    onChange={(e) => handleUpdate({ category: e.target.value })}
                    options={CATEGORY_OPTIONS}
                  />
                  <Select
                    value={ticket.urgency}
                    onChange={(e) => handleUpdate({ urgency: e.target.value })}
                    options={URGENCY_OPTIONS}
                  />
                  <Select
                    value={ticket.assigned_team}
                    onChange={(e) => handleUpdate({ assigned_team: e.target.value })}
                    options={TEAM_OPTIONS}
                  />
                </div>
              </Card>
            </div>
          )}

          {activeTab === 'emails' && (
            <div className="space-y-3">
              <Card padding="p-0">
                {ticket.emails?.length ? ticket.emails.map((email) => (
                  <div
                    key={email.id}
                    className={cn(
                      'p-4 border-b border-border last:border-0',
                      email.is_duplicate && 'bg-red-50'
                    )}
                  >
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="font-medium text-text">{email.sender_name}</span>
                          <span className="text-text-muted text-sm">{email.sender_email}</span>
                          {email.is_duplicate && (
                            <Badge variant="danger" className="text-xs">Duplicate</Badge>
                          )}
                        </div>
                        <p className="font-medium text-text">{email.subject || '(no subject)'}</p>
                      </div>
                      <div className="text-right text-sm text-text-muted whitespace-nowrap">
                        <p>{formatDate(email.received_at)}</p>
                        <p className="text-xs">{formatRelativeTime(email.received_at)} ago</p>
                      </div>
                    </div>
                    <p className="text-text-muted text-sm whitespace-pre-wrap line-clamp-3">{email.body}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm">
                      <div>
                        <p className="font-medium text-text">Ticket SLA deadline</p>
                        <p className="text-text-muted">{ticket.deadline ? formatDate(ticket.deadline) : 'No SLA deadline for this ticket'}</p>
                      </div>
                      {ticket.deadline && (
                        <Countdown secondsLeft={ticket.seconds_left} isOverdue={ticket.is_overdue} isEscalated={ticket.is_escalated} />
                      )}
                    </div>
                  </div>
                )) : <p className="p-4 text-sm text-text-muted">No email messages are available for this ticket.</p>}
              </Card>
            </div>
          )}

          {activeTab === 'activity' && (
            <Card padding="p-4">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm text-text-muted">
                  <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-primary" />
                  </span>
                  <div>
                    <p className="font-medium text-text">Ticket created</p>
                    <p className="text-text-muted">{formatDate(ticket.created_at)}</p>
                  </div>
                </div>
                {ticket.reply_draft && (
                  <div className="flex items-center gap-2 text-sm text-text-muted">
                    <span className="w-8 h-8 rounded-full bg-purple/10 flex items-center justify-center">
                      <MessageSquare className="w-4 h-4 text-purple" />
                    </span>
                    <div>
                      <p className="font-medium text-text">Reply draft generated</p>
                      <p className="text-text-muted">Status moved to Draft Ready</p>
                    </div>
                  </div>
                )}
                {ticket.status !== 'new' && (
                  <div className="flex items-center gap-2 text-sm text-text-muted">
                    <span className="w-8 h-8 rounded-full bg-blue/10 flex items-center justify-center">
                      <Edit className="w-4 h-4 text-blue" />
                    </span>
                    <div>
                      <p className="font-medium text-text">Status changed to {capitalize(ticket.status.replace('_', ' '))}</p>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>

      {showSuggestionModal && suggestionResult && (
        <Modal
          isOpen={showSuggestionModal}
          onClose={() => setShowSuggestionModal(false)}
          title="Suggestion Result"
          size="lg"
        >
          <div className="space-y-3">
            <div className="bg-gray-50 p-4 rounded-lg border border-border whitespace-pre-wrap">
              {suggestionResult}
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="secondary" onClick={() => navigator.clipboard.writeText(suggestionResult)}>
                <Copy className="w-4 h-4 mr-1" />
                Copy
              </Button>
              <Button onClick={() => setShowSuggestionModal(false)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
