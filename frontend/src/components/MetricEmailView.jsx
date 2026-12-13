import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Mail, ExternalLink } from 'lucide-react';
import api from '../api';
import { formatDate, formatRelativeTime } from '../lib/utils';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Badge } from './ui/Badge';
import { Countdown } from './Countdown';

const METRICS = {
  total_tickets: { title: 'All tickets', description: 'Emails attached to every ticket.', params: {} },
  open_tickets: { title: 'Open tickets', description: 'Emails attached to tickets that are not resolved.', params: { open_only: true } },
  overdue: { title: 'Overdue tickets', description: 'Emails attached to tickets past their SLA deadline.', params: { overdue: true } },
  near_breach: { title: 'Near SLA breach', description: 'Emails attached to tickets approaching their SLA deadline.', params: { near_breach: true } },
  duplicates_blocked: { title: 'Duplicate emails blocked', description: 'Duplicate email messages and the SLA details of their ticket threads.', params: { duplicates_only: true } },
};

export function MetricEmailView({ metric, onBack, onOpenTicket }) {
  const [emails, setEmails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const config = METRICS[metric] || METRICS.total_tickets;

  const fetchEmails = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const { data } = await api.listEmails(config.params);
      setEmails(data);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Could not load email details.');
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    fetchEmails();
    const refreshAfterReconnect = (event) => {
      if (event.detail?.view === 'metric_details') fetchEmails();
    };
    window.addEventListener('projectk:reconnected', refreshAfterReconnect);
    return () => window.removeEventListener('projectk:reconnected', refreshAfterReconnect);
  }, [fetchEmails]);

  const ticketCount = new Set(emails.map((email) => email.ticket_id)).size;

  return (
    <section className="h-full min-h-0 overflow-y-auto bg-bg p-4 lg:p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-text">{config.title}</h2>
            <p className="mt-1 text-sm text-text-muted">{config.description}</p>
            {!loading && !error && <p className="mt-2 text-sm text-text-muted">{emails.length} emails across {ticketCount} tickets</p>}
          </div>
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Button>
        </div>

        {loading ? (
          <p role="status" className="py-8 text-center text-sm text-text-muted">Loading related emails…</p>
        ) : error ? (
          <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>
        ) : emails.length === 0 ? (
          <Card className="py-10 text-center text-sm text-text-muted">No emails match this category.</Card>
        ) : (
          emails.map((email) => (
            <Card key={email.id} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Mail className="h-4 w-4 text-primary" />
                    <h3 className="font-semibold text-text">{email.subject || email.ticket_subject || '(no subject)'}</h3>
                    {email.is_duplicate && <Badge variant="danger">Duplicate</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-text-muted">{email.sender_name} · {email.sender_email}</p>
                  <p className="mt-1 text-xs text-text-muted">Received {formatDate(email.received_at)} · {formatRelativeTime(email.received_at)} ago · Ticket #{email.ticket_id}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => onOpenTicket({ id: email.ticket_id })}>
                  <ExternalLink className="h-4 w-4" />
                  Open thread
                </Button>
              </div>

              <p className="whitespace-pre-wrap break-words text-sm text-text">{email.body || 'No email body.'}</p>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                <div className="text-sm">
                  <p className="font-medium text-text">Ticket SLA deadline</p>
                  <p className="text-text-muted">{email.deadline ? formatDate(email.deadline) : 'No SLA deadline for this ticket'}</p>
                </div>
                {email.deadline && (
                  <Countdown secondsLeft={email.seconds_left} isOverdue={email.is_overdue} isEscalated={email.is_escalated} />
                )}
                <div className="text-xs text-text-muted">
                  {email.category} · {email.urgency} urgency · {email.status.replace('_', ' ')}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </section>
  );
}
