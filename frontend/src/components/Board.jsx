import { useState, useEffect, useCallback } from 'react';
import { Search, RefreshCw, AlertTriangle, Upload, MessageSquare } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Select } from './ui/Input';
import { TicketCard } from './TicketCard';
import { IngestPanel } from './IngestPanel';
import api from '../api';

const STATUSES = ['new', 'draft_ready', 'ticket_created', 'resolved'];

export function Board({ onOpenTicket, onOpenChat, initialFilters = {} }) {
  const [tickets, setTickets] = useState([]);
  const [filteredTickets, setFilteredTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(() => ({
    status: '',
    category: '',
    urgency: '',
    overdue: '',
    search: '',
    ...initialFilters,
  }));
  const [pendingFilters, setPendingFilters] = useState(null); // Filters waiting to be applied
  const [showIngest, setShowIngest] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [boardSettings, setBoardSettings] = useState(null);

  const fetchTickets = useCallback(async (filterSet = filters) => {
    try {
      setLoading(true);
      const response = await api.listTickets(filterSet);
      setTickets(response.data);
      setFilteredTickets(response.data);
      setFetchError('');
    } catch (err) {
      setFetchError(err.response?.data?.detail || 'Could not load tickets. Check the API connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.getSettings()
      .then(({ data }) => { if (active) setBoardSettings(data); })
      .catch(() => { if (active) setBoardSettings(null); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    fetchTickets(filters);
    const seconds = boardSettings?.auto_refresh_seconds ?? 15;
    if (seconds === 0) return undefined;
    const interval = setInterval(() => fetchTickets(filters), seconds * 1000);
    return () => clearInterval(interval);
  }, [fetchTickets, filters, boardSettings?.auto_refresh_seconds]);

  const handleFilterChange = (key, value) => {
    setPendingFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleSearch = (value) => {
    handleFilterChange('search', value);
  };

  const applyFilters = () => {
    if (pendingFilters) {
      setFilters((prev) => ({ ...prev, ...pendingFilters }));
      setPendingFilters(null);
    }
  };

  const clearFilters = () => {
    setFilters({ status: '', category: '', urgency: '', overdue: '', search: '' });
    setPendingFilters(null);
  };

  const hasActiveFilters = Object.values(filters).some((value) => value !== '');
  const hasPendingChanges = pendingFilters && Object.values(pendingFilters).some((v) => v !== '');

  const applySearchFilter = (tickets) => {
    if (!filters.search) return tickets;
    const search = filters.search.toLowerCase();
    return tickets.filter((t) =>
      t.subject?.toLowerCase().includes(search) ||
      t.sender_name?.toLowerCase().includes(search) ||
      t.sender_email?.toLowerCase().includes(search) ||
      t.summary?.toLowerCase().includes(search) ||
      t.order_id?.toLowerCase().includes(search) ||
      t.account_id?.toLowerCase().includes(search)
    );
  };

  const boardTickets = boardSettings?.hide_spam_from_board
    ? filteredTickets.filter((ticket) => ticket.category !== 'spam')
    : filteredTickets;
  const ticketsByStatus = STATUSES.reduce((acc, status) => {
    acc[status] = applySearchFilter(boardTickets.filter((t) => t.status === status));
    return acc;
  }, {});
  const boardTicketCount = boardTickets.filter((ticket) => !filters.search || applySearchFilter([ticket]).length > 0).length;

  const statusLabels = {
    new: 'New',
    draft_ready: 'Draft Ready',
    ticket_created: 'Ticket Created',
    resolved: 'Resolved',
  };

  const statusColors = {
    new: 'bg-blue-50 border-blue-200',
    draft_ready: 'bg-purple-50 border-purple-200',
    ticket_created: 'bg-amber-50 border-amber-200',
    resolved: 'bg-green-50 border-green-200',
  };

  // Show pending filter values in dropdowns, fall back to applied filters
  const displayFilters = pendingFilters || filters;

  return (
    <div className="h-full flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border-b border-border bg-surface sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-text">Board</h1>
          <span className="px-2 py-0.5 bg-primary-light text-primary-dark rounded-full text-xs font-medium">
            {boardTicketCount} tickets
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light" />
            <input
              type="text"
              placeholder="Search tickets..."
              value={displayFilters.search}
              onChange={(e) => handleSearch(e.target.value)}
              className="pl-10 pr-4 py-2 w-64 border border-border rounded-lg bg-white text-text placeholder-text-light focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>

          <Select
            value={displayFilters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
            options={[{ value: '', label: 'All Status' }, ...STATUSES.map((s) => ({ value: s, label: statusLabels[s] }))]}
            className="w-40"
          />
          <Select
            value={displayFilters.category}
            onChange={(e) => handleFilterChange('category', e.target.value)}
            options={[{ value: '', label: 'All Categories' }, { value: 'bug', label: 'Bug' }, { value: 'refund', label: 'Refund' }, { value: 'inquiry', label: 'Inquiry' }, { value: 'spam', label: 'Spam' }]}
            className="w-40"
          />
          <Select
            value={displayFilters.urgency}
            onChange={(e) => handleFilterChange('urgency', e.target.value)}
            options={[{ value: '', label: 'All Urgency' }, { value: 'critical', label: 'Critical' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]}
            className="w-40"
          />
          <Select
            value={displayFilters.overdue}
            onChange={(e) => handleFilterChange('overdue', e.target.value)}
            options={[{ value: '', label: 'All' }, { value: 'true', label: 'Overdue' }, { value: 'false', label: 'Not Overdue' }]}
            className="w-36"
          />
          {hasPendingChanges && (
            <Button size="sm" onClick={applyFilters} className="bg-primary text-white">
              Apply Filters
            </Button>
          )}
          {hasActiveFilters && (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => fetchTickets(filters)} loading={loading}>
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowIngest(true)}>
            <Upload className="w-4 h-4 mr-1" />
            Ingest
          </Button>
          <Button onClick={() => onOpenChat()}>
            <MessageSquare className="w-4 h-4 mr-1" />
            Chat
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {fetchError && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{fetchError}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 h-full min-h-[calc(100vh-200px)]">
          {STATUSES.map((status) => (
            <div key={status} className="flex flex-col">
              <div className={cn('px-3 py-2 rounded-t-xl font-semibold text-sm', statusColors[status])}>
                <div className="flex items-center justify-between">
                  <span>{statusLabels[status]}</span>
                  <span className="px-2 py-0.5 bg-white/50 rounded-full text-xs font-mono">
                    {ticketsByStatus[status]?.length || 0}
                  </span>
                </div>
              </div>
              <div className={cn('flex-1 overflow-y-auto p-2 space-y-2', statusColors[status], 'rounded-b-xl')}>
                {loading && tickets.length === 0 ? (
                  [...Array(3)].map((_, i) => (
                    <div key={i} className="h-32 bg-white/50 rounded-xl animate-pulse" />
                  ))
                ) : ticketsByStatus[status]?.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-text-muted py-8">
                    <AlertTriangle className="w-10 h-10 mb-2 opacity-30" />
                    <p className="text-sm">{hasActiveFilters ? 'No tickets match these filters' : 'No tickets'}</p>
                  </div>
                ) : (
                  ticketsByStatus[status].map((ticket) => (
                    <TicketCard
                      key={ticket.id}
                      ticket={ticket}
                      onClick={() => onOpenTicket(ticket)}
                      onReplyDraft={async (ticketId) => {
                        if (ticket.reply_draft) {
                          onOpenTicket(ticket);
                          return;
                        }
                        await api.generateReplyDraft(ticketId);
                        await fetchTickets();
                      }}
                      onSuggestion={(ticketId, action) => api.runSuggestion(ticketId, action)}
                    />
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {showIngest && (
        <div
          className="fixed inset-0 z-40 overflow-y-auto bg-black/40 p-4"
          role="presentation"
          onClick={() => setShowIngest(false)}
        >
          <div className="mx-auto mt-8 w-full max-w-2xl" onClick={(event) => event.stopPropagation()}>
            <IngestPanel
              onClose={() => setShowIngest(false)}
              onSuccess={() => { fetchTickets(); }}
              onOpenTicket={onOpenTicket}
            />
          </div>
        </div>
      )}

    </div>
  );
}
