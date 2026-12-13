import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Search, RefreshCw, AlertTriangle, Upload, MessageSquare, Filter, X, Check } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Select } from './ui/Input';
import { TicketCard } from './TicketCard';
import { IngestPanel } from './IngestPanel';
import api from '../api';

const STATUSES = ['new', 'draft_ready', 'ticket_created', 'resolved'];
const STATUS_LABELS = {
  new: 'New',
  draft_ready: 'Draft Ready',
  ticket_created: 'Ticket Created',
  resolved: 'Resolved',
};

const STATUS_COLORS = {
  new: 'bg-blue-50 border-blue-200 dark:bg-blue-900/30 dark:border-blue-800',
  draft_ready: 'bg-purple-50 border-purple-200 dark:bg-purple-900/30 dark:border-purple-800',
  ticket_created: 'bg-amber-50 border-amber-200 dark:bg-amber-900/30 dark:border-amber-800',
  resolved: 'bg-green-50 border-green-200 dark:bg-green-900/30 dark:border-green-800',
};

const STATUS_TEXT_COLORS = {
  new: 'text-blue-700 dark:text-blue-300',
  draft_ready: 'text-purple-700 dark:text-purple-300',
  ticket_created: 'text-amber-700 dark:text-amber-300',
  resolved: 'text-green-700 dark:text-green-300',
};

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
  useEffect(() => {
    if (Object.keys(initialFilters).length) {
      setFilters((current) => ({ ...current, ...initialFilters }));
    }
  }, [initialFilters]);
  const [pendingFilters, setPendingFilters] = useState(null);
  const [showIngest, setShowIngest] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [boardSettings, setBoardSettings] = useState(null);
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [activeView, setActiveView] = useState('board');
  const [duplicates, setDuplicates] = useState([]);
  const [duplicatesLoading, setDuplicatesLoading] = useState(false);

  // Drag & Drop state
  const [draggedTicketId, setDraggedTicketId] = useState(null);
  const [dragOverStatus, setDragOverStatus] = useState(null);

  // Keyboard shortcuts
  const searchInputRef = useRef(null);

  const fetchTickets = useCallback(async (filterSet) => {
    try {
      setLoading(true);
      const response = await api.listTickets(filterSet);
      if (!Array.isArray(response.data)) {
        setTickets([]);
        setFilteredTickets([]);
        setFetchError('The tickets API returned an invalid response. Check the backend connection.');
        return;
      }
      setTickets(response.data);
      setFilteredTickets(response.data);
      setFetchError('');
    } catch (error) {
      setFetchError(error.response?.data?.detail || 'Could not load tickets. Check the API connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Drag & Drop handlers
  const handleDragStart = useCallback((e, ticketId) => {
    setDraggedTicketId(ticketId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', ticketId);
  }, []);

  const handleDragEnd = useCallback(() => {
    setDraggedTicketId(null);
    setDragOverStatus(null);
  }, []);

  const handleDragOver = useCallback((e, status) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverStatus(status);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOverStatus(null);
  }, []);

  const handleDrop = useCallback(async (e, targetStatus) => {
    e.preventDefault();
    const ticketId = e.dataTransfer.getData('text/plain') || draggedTicketId;
    setDragOverStatus(null);

    if (!ticketId || !targetStatus) return;

    const ticket = tickets.find(t => t.id === parseInt(ticketId));
    if (!ticket || ticket.status === targetStatus) return;

    try {
      setTickets(prev => prev.map(t => t.id === parseInt(ticketId) ? { ...t, status: targetStatus } : t));
      setFilteredTickets(prev => prev.map(t => t.id === parseInt(ticketId) ? { ...t, status: targetStatus } : t));

      await api.updateTicket(parseInt(ticketId), { status: targetStatus });
      await fetchTickets(filters);
    } catch (err) {
      setTickets(prev => prev.map(t => t.id === parseInt(ticketId) ? { ...t, status: ticket.status } : t));
      setFilteredTickets(prev => prev.map(t => t.id === parseInt(ticketId) ? { ...t, status: ticket.status } : t));
      setFetchError('Failed to move ticket. Please try again.');
    }
  }, [draggedTicketId, tickets, filters, fetchTickets]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === '/' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setShowIngest(false);
        setFilterPanelOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchDuplicates = useCallback(async () => {
    try {
      setDuplicatesLoading(true);
      const response = await api.listEmails({ duplicates_only: true, limit: 100 });
      setDuplicates(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error('Failed to fetch duplicates:', error);
    } finally {
      setDuplicatesLoading(false);
    }
  }, []);

  const fetchBoardSettings = useCallback(async () => {
    try {
      const { data } = await api.getSettings();
      setBoardSettings(data);
    } catch {
      setBoardSettings(null);
    }
  }, []);

  useEffect(() => {
    fetchTickets(filters);
  }, [fetchTickets, filters]);

  useEffect(() => {
    fetchDuplicates();
    fetchBoardSettings();
  }, [fetchDuplicates, fetchBoardSettings]);

  useEffect(() => {
    const refreshAfterReconnect = (event) => {
      if (event.detail?.view !== 'board') return;
      fetchTickets(filters);
      fetchDuplicates();
      fetchBoardSettings();
    };
    window.addEventListener('projectk:reconnected', refreshAfterReconnect);
    return () => window.removeEventListener('projectk:reconnected', refreshAfterReconnect);
  }, [fetchTickets, fetchDuplicates, fetchBoardSettings, filters]);

  useEffect(() => {
    if (!boardSettings?.auto_refresh_seconds || boardSettings.auto_refresh_seconds < 5) return;
    const seconds = boardSettings.auto_refresh_seconds;
    const interval = setInterval(() => {
      fetchTickets(filters);
      fetchDuplicates();
    }, seconds * 1000);
    return () => clearInterval(interval);
  }, [fetchTickets, fetchDuplicates, filters, boardSettings?.auto_refresh_seconds]);

  const handleFilterChange = (key, value) => {
    setPendingFilters(prev => ({ ...(prev || filters), [key]: value }));
  };

  const handleSearch = (value) => {
    setFilters(prev => ({ ...prev, search: value }));
  };

  const applyFilters = () => {
    setFilters(pendingFilters || filters);
    setPendingFilters(null);
    setFilterPanelOpen(false);
  };

  const clearFilters = () => {
    setFilters({ status: '', category: '', urgency: '', overdue: '', search: '' });
    setPendingFilters(null);
    setFilterPanelOpen(false);
  };

  const hasActiveFilters = useMemo(() =>
    Object.values(filters).some((value) => value !== ''),
    [filters]
  );

  const hasPendingChanges = useMemo(() =>
    pendingFilters && Object.values(pendingFilters).some((v) => v !== ''),
    [pendingFilters]
  );

  const displayFilters = pendingFilters || filters;

  const applySearchFilter = useCallback((ticketList, searchTerm) => {
    if (!searchTerm) return ticketList;
    const search = searchTerm.toLowerCase();
    return ticketList.filter((t) =>
      t.subject?.toLowerCase().includes(search) ||
      t.sender_name?.toLowerCase().includes(search) ||
      t.sender_email?.toLowerCase().includes(search) ||
      t.summary?.toLowerCase().includes(search) ||
      t.order_id?.toLowerCase().includes(search) ||
      t.account_id?.toLowerCase().includes(search)
    );
  }, []);

  const boardTickets = useMemo(() => {
    let result = boardSettings?.hide_spam_from_board
      ? filteredTickets.filter((ticket) => ticket.category !== 'spam')
      : filteredTickets;
    result = applySearchFilter(result, filters.search);
    return result;
  }, [filteredTickets, boardSettings?.hide_spam_from_board, filters.search, applySearchFilter]);

  const ticketsByStatus = useMemo(() =>
    STATUSES.reduce((acc, status) => {
      acc[status] = boardTickets.filter((t) => t.status === status);
      return acc;
    }, {}),
  [boardTickets]);

  const boardTicketCount = useMemo(() =>
    boardTickets.filter((ticket) => !filters.search || applySearchFilter([ticket], filters.search).length > 0).length,
  [boardTickets, filters.search, applySearchFilter]);

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border-b border-border bg-surface/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center shadow-lg shadow-primary/25">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2m10 0h2a2 2 0 012 2v10a2 2 0 01-2 2h-2m-10 0H5a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2m-4 0V7" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold text-text">{activeView === 'board' ? 'Board' : 'Duplicate Blocked'}</h1>
            <p className="text-xs text-text-muted">
              {activeView === 'board'
                ? `Kanban workflow · {boardTicketCount} tickets`
                : `Blocked duplicates · {duplicates.length} emails`
              }
            </p>
          </div>
        </div>

        {/* View Tabs */}
        <div className="flex gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-xl self-center sm:self-auto">
          <Button
            variant={activeView === 'board' ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setActiveView('board')}
            className="rounded-lg"
          >
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2m10 0h2a2 2 0 012 2v10a2 2 0 01-2 2h-2m-10 0H5a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2m-4 0V7" />
            </svg>
            Board
          </Button>
          <Button
            variant={activeView === 'duplicates' ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setActiveView('duplicates')}
            className="rounded-lg flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Duplicate Blocked
            {duplicates.length > 0 && <span className="px-2 py-0.5 text-xs bg-red-500 text-white rounded-full">{duplicates.length}</span>}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative flex-1 sm:w-64 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search tickets..."
              value={displayFilters.search}
              onChange={(e) => handleSearch(e.target.value)}
              className="pl-10 pr-4 py-2 w-full border border-border rounded-xl bg-white dark:bg-gray-800 text-text placeholder-text-light focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          {/* Filter Button - Mobile */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFilterPanelOpen(!filterPanelOpen)}
            className="sm:hidden flex items-center gap-2"
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
            {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-primary" />}
          </Button>

          {/* Filter Panel - Desktop */}
          <div className="hidden sm:flex items-center gap-2">
            <Select
              value={displayFilters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              options={[{ value: '', label: 'All Status' }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))]}
              className="w-36"
              placeholder="Status"
            />
            <Select
              value={displayFilters.category}
              onChange={(e) => handleFilterChange('category', e.target.value)}
              options={[{ value: '', label: 'All Categories' }, { value: 'bug', label: 'Bug' }, { value: 'refund', label: 'Refund' }, { value: 'inquiry', label: 'Inquiry' }, { value: 'spam', label: 'Spam' }]}
              className="w-36"
              placeholder="Category"
            />
            <Select
              value={displayFilters.urgency}
              onChange={(e) => handleFilterChange('urgency', e.target.value)}
              options={[{ value: '', label: 'All Urgency' }, { value: 'critical', label: 'Critical' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]}
              className="w-36"
              placeholder="Urgency"
            />
            <Select
              value={displayFilters.overdue}
              onChange={(e) => handleFilterChange('overdue', e.target.value)}
              options={[{ value: '', label: 'All' }, { value: 'true', label: 'Overdue' }, { value: 'false', label: 'Not Overdue' }]}
              className="w-32"
              placeholder="SLA"
            />
          </div>

          {/* Apply/Clear Buttons */}
          {hasPendingChanges && (
            <Button size="sm" onClick={applyFilters} className="bg-primary text-white hover:bg-primary-hover flex items-center gap-2">
              <Check className="w-4 h-4" />
              Apply
            </Button>
          )}
          {hasActiveFilters && (
            <Button variant="outline" size="sm" onClick={clearFilters} className="flex items-center gap-2">
              <X className="w-4 h-4" />
              Clear
            </Button>
          )}

          <Button variant="outline" size="sm" onClick={() => fetchTickets(filters)} loading={loading} className="flex items-center gap-2">
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowIngest(true)} className="flex items-center gap-2">
            <Upload className="w-4 h-4" />
            <span className="hidden sm:inline">Ingest</span>
          </Button>
          <Button onClick={() => onOpenChat()} className="flex items-center gap-2 bg-primary text-white hover:bg-primary-hover">
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">AI Chat</span>
          </Button>
        </div>
      </div>

      {/* Mobile Filter Panel */}
      {filterPanelOpen && (
        <div className="sm:hidden p-4 border-b border-border bg-surface/80 backdrop-blur-sm animate-slide-down">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-text">Filters</h3>
            <Button variant="ghost" size="icon" onClick={() => setFilterPanelOpen(false)}>
              <X className="w-5 h-5" />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Select
              value={displayFilters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              options={[{ value: '', label: 'All Status' }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))]}
              className="w-full"
              placeholder="Status"
            />
            <Select
              value={displayFilters.category}
              onChange={(e) => handleFilterChange('category', e.target.value)}
              options={[{ value: '', label: 'All Categories' }, { value: 'bug', label: 'Bug' }, { value: 'refund', label: 'Refund' }, { value: 'inquiry', label: 'Inquiry' }, { value: 'spam', label: 'Spam' }]}
              className="w-full"
              placeholder="Category"
            />
            <Select
              value={displayFilters.urgency}
              onChange={(e) => handleFilterChange('urgency', e.target.value)}
              options={[{ value: '', label: 'All Urgency' }, { value: 'critical', label: 'Critical' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]}
              className="w-full"
              placeholder="Urgency"
            />
            <Select
              value={displayFilters.overdue}
              onChange={(e) => handleFilterChange('overdue', e.target.value)}
              options={[{ value: '', label: 'All' }, { value: 'true', label: 'Overdue' }, { value: 'false', label: 'Not Overdue' }]}
              className="w-full"
              placeholder="SLA"
            />
          </div>
          <div className="flex gap-2">
            {hasPendingChanges && (
              <Button size="sm" onClick={applyFilters} className="flex-1 bg-primary text-white">
                Apply Filters
              </Button>
            )}
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={clearFilters} className="flex-1">
                Clear All
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Board Content */}
      <div className="flex-1 overflow-auto p-4">
        {fetchError && <p role="alert" className="mb-4 rounded-lg bg-danger-light p-3 text-sm text-danger">{fetchError}</p>}

        {activeView === 'board' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 h-full min-h-[calc(100vh-200px)]">
            {STATUSES.map((status) => (
            <div key={status} className="flex flex-col">
              {/* Column Header */}
              <div className={cn('px-4 py-3 rounded-t-2xl font-semibold text-sm', STATUS_COLORS[status], STATUS_TEXT_COLORS[status])}>
                <div className="flex items-center justify-between">
                  <span>{STATUS_LABELS[status]}</span>
                  <span className="px-2 py-0.5 bg-white/50 dark:bg-gray-800/50 rounded-full text-xs font-mono">
                    {ticketsByStatus[status]?.length || 0}
                  </span>
                </div>
              </div>

              {/* Column Content */}
              <div
                className={cn('flex-1 overflow-y-auto p-2 space-y-3', STATUS_COLORS[status], 'rounded-b-2xl', dragOverStatus === status && 'ring-2 ring-primary ring-offset-2 bg-primary/5')}
                onDragOver={(e) => handleDragOver(e, status)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, status)}
                role="list"
                aria-label={`${STATUS_LABELS[status]} tickets`}
              >
                {loading && tickets.length === 0 ? (
                  [...Array(3)].map((_, i) => (
                    <div key={i} className="h-32 skeleton rounded-xl" />
                  ))
                ) : ticketsByStatus[status]?.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-text-muted py-8">
                    <AlertTriangle className="w-10 h-10 mb-2 opacity-30" />
                    <p className="text-sm">{hasActiveFilters ? 'No tickets match these filters' : 'No tickets'}</p>
                    {dragOverStatus === status && (
                      <p className="text-xs text-primary mt-2">Drop ticket here</p>
                    )}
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
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, ticket.id)}
                      onDragEnd={handleDragEnd}
                    />
                  ))
                )}
              </div>
            </div>
            ))}
          </div>
        )}

        {activeView === 'duplicates' && (
          <div className="flex-1 overflow-auto p-4">
            {duplicatesLoading ? (
              <div className="flex items-center justify-center h-full">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : duplicates.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-text-muted py-8">
                <svg className="w-16 h-16 mb-4 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <p className="text-lg font-medium">No duplicate emails blocked</p>
                <p className="text-sm">Duplicate emails will appear here when detected</p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-text-muted mb-4">{duplicates.length} duplicate email(s) blocked by threading rules</p>
                {duplicates.map((email) => (
                  <div
                    key={email.id}
                    className="p-4 border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 rounded-xl"
                  >
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="font-medium text-text">{email.sender_name}</span>
                          <span className="text-text-muted text-sm">{email.sender_email}</span>
                          <span className="px-2 py-0.5 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs font-medium rounded-full">
                            Blocked as Duplicate
                          </span>
                          <span className="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-medium rounded-full capitalize">{email.category}</span>
                        </div>
                        <p className="font-medium text-text">{email.subject || '(no subject)'}</p>
                      </div>
                      <div className="text-right text-sm text-text-muted whitespace-nowrap">
                        <p>{email.received_at ? new Date(email.received_at).toLocaleString() : 'Unknown time'}</p>
                      </div>
                    </div>
                    <p className="text-text-muted text-sm line-clamp-2">{email.body}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-red-200 dark:border-red-800 pt-3 text-sm">
                      <div>
                        <p className="font-medium text-text">Original Ticket SLA deadline</p>
                        <p className="text-text-muted">
                          {email.deadline ? new Date(email.deadline).toLocaleString() : 'No SLA deadline'}
                        </p>
                      </div>
                      {email.seconds_left !== null && email.seconds_left !== undefined && (
                        <div className={cn('px-3 py-1 rounded-full text-xs font-mono',
                          email.is_overdue ? 'bg-red-100 text-red-700' :
                          email.is_escalated ? 'bg-yellow-100 text-yellow-700' :
                          'bg-green-100 text-green-700'
                        )}>
                          {email.is_overdue ? 'OVERDUE' :
                           email.is_escalated ? `Escalated (${Math.floor((email.seconds_left || 0) / 3600)}h)` :
                           `${Math.floor((email.seconds_left || 0) / 3600)}h left`}
                        </div>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onOpenTicket({ id: email.ticket_id })}
                      >
                        View Original Ticket
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Ingest Modal */}
        {showIngest && (
          <div
            className="fixed inset-0 z-40 overflow-y-auto bg-black/40 p-4"
            role="presentation"
            onClick={() => setShowIngest(false)}
          >
            <div className="mx-auto mt-8 w-full max-w-2xl" onClick={(event) => event.stopPropagation()}>
              <IngestPanel
                onClose={() => setShowIngest(false)}
                onSuccess={() => fetchTickets()}
                onOpenTicket={onOpenTicket}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
