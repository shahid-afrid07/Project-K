import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  Bot,
  User,
  MessageSquare,
  X,
  Sparkles,
  Zap,
  Database,
  AlertTriangle,
  Clock,
  Users,
  Copy,
  BarChart2,
  RefreshCw,
  TrendingUp,
  Filter,
  Mic2,
  Info,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import api from '../api';
import { marked } from 'marked';

const QUICK_ACTIONS = [
  { label: 'Critical bugs', query: 'Show all critical bugs with details', icon: AlertTriangle, color: 'text-red-500', bg: 'bg-red-500/10' },
  { label: 'Overdue tickets', query: 'Which tickets are overdue?', icon: Clock, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  { label: 'Refunds needing review', query: 'Which refunds need senior review?', icon: Users, color: 'text-blue-500', bg: 'bg-blue-500/10' },
  { label: 'System stats', query: 'Give me full system statistics', icon: BarChart2, color: 'text-purple-500', bg: 'bg-purple-500/10' },
  { label: 'Similar issues', query: 'Find similar issues reported by different customers', icon: Filter, color: 'text-green-500', bg: 'bg-green-500/10' },
  { label: 'Recent activity', query: 'What happened in the last 24 hours?', icon: TrendingUp, color: 'text-orange-500', bg: 'bg-orange-500/10' },
];

function formatMessage(content) {
  if (!content) return '';
  return marked.parse(content, { async: false, breaks: true });
}

function MessageBubble({ message, index, onTicketClick, onCopy, now }) {
  const isUser = message.role === 'user';
  const isError = message.error;

  return (
    <div
      key={index}
      className={cn(
        'flex gap-3 animate-slide-up',
        isUser && 'justify-end'
      )}
    >
      {!isUser && (
        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-gradient-to-br from-primary/20 to-primary/10 border border-primary/20">
          <Bot className="w-5 h-5 text-primary" />
        </div>
      )}

      <div
        className={cn(
          'max-w-[85%] relative',
          isUser ? 'order-2' : 'order-1'
        )}
      >
        <div
          className={cn(
            'rounded-2xl px-4 py-3 shadow-sm',
            isUser
              ? 'bg-gradient-to-br from-primary to-primary/90 text-white rounded-br-none'
              : 'bg-white dark:bg-gray-800 text-text border border-border rounded-bl-none shadow-md'
          )}
        >
          {isError ? (
            <div className="flex items-center gap-2 text-red-500">
              <AlertTriangle className="w-5 h-5" />
              <span>{message.content}</span>
            </div>
          ) : (
            <div
              className={cn('whitespace-pre-wrap', isUser ? '' : 'prose prose-sm dark:prose-invert max-w-none')}
              dangerouslySetInnerHTML={{ __html: formatMessage(message.content) }}
            />
          )}

          {message.ticketIds?.length && !isUser && (
            <div className="mt-3 pt-3 border-t border-border/50">
              <div className="flex items-center gap-2 mb-2 text-xs font-medium text-text-muted">
                <BarChart2 className="w-4 h-4" />
                Referenced Tickets
              </div>
              <div className="flex flex-wrap gap-2">
                {message.ticketIds.slice(0, 8).map((id) => (
                  <Button
                    key={id}
                    size="xs"
                    variant="outline"
                    className="h-7 px-2 gap-1"
                    onClick={() => onTicketClick(id)}
                  >
                    <Database className="w-3 h-3" />
                    #{id}
                  </Button>
                ))}
                {message.ticketIds.length > 8 && (
                  <Button size="xs" variant="ghost" className="h-7 px-2 text-text-muted">
                    +{message.ticketIds.length - 8} more
                  </Button>
                )}
              </div>
            </div>
          )}

          {!isUser && !isError && (
            <div className="mt-2 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button
                size="xs"
                variant="ghost"
                className="h-6 px-2 gap-1 hover:bg-primary/10"
                onClick={() => onCopy(message.content)}
              >
                <Copy className="w-3 h-3" />
                <span className="text-xs">Copy</span>
              </Button>
              <span className="text-xs text-text-muted">Press to copy</span>
            </div>
          )}
        </div>

        <div className={cn('mt-1 text-xs text-text-muted/60 flex items-center gap-1', isUser && 'justify-end')}>
          {isUser && <User className="w-3 h-3" />}
          {!isUser && <Bot className="w-3 h-3" />}
          <span>{new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </div>

      {isUser && (
        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-gradient-to-br from-blue-500 to-blue-600">
          <User className="w-5 h-5 text-white" />
        </div>
      )}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-3 animate-fade-in">
      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 bg-gradient-to-br from-primary/20 to-primary/10 border border-primary/20">
        <Bot className="w-5 h-5 text-primary" />
      </div>
      <div className="bg-white dark:bg-gray-800 rounded-2xl rounded-bl-none px-4 py-3 shadow-md border border-border flex items-center gap-2">
        <div className="flex gap-1">
          <div className="w-2 h-2 rounded-full bg-primary/30 animate-bounce" style={{ animationDelay: '0ms' }} />
          <div className="w-2 h-2 rounded-full bg-primary/30 animate-bounce" style={{ animationDelay: '150ms' }} />
          <div className="w-2 h-2 rounded-full bg-primary/30 animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
        <span className="text-text-muted text-sm ml-2">AI is thinking...</span>
      </div>
    </div>
  );
}

function StatsCard({ icon: Icon, label, value, trend, color }) {
  return (
    <div className="flex items-center gap-3 p-3 bg-white/50 dark:bg-gray-800/50 rounded-xl border border-border/50">
      <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', color.bg)}>
        <Icon className={cn('w-5 h-5', color.text)} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-text-muted truncate">{label}</p>
        <p className="font-bold text-text truncate">{value}</p>
      </div>
      {trend && (
        <div className="flex items-center gap-1 text-xs font-medium text-green-600">
          <TrendingUp className="w-3 h-3" />
          <span>{trend}</span>
        </div>
      )}
    </div>
  );
}

function QuickActionButton({ action, onClick, disabled }) {
  const Icon = action.icon;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => onClick(action.query)}
      disabled={disabled}
      className={cn(
        'gap-2 h-10 px-3',
        'hover:shadow-md transition-all duration-200',
        'border-border/50 hover:border-primary/30'
      )}
    >
      <Icon className={cn('w-4 h-4', action.color)} />
      <span className="text-xs font-medium">{action.label}</span>
    </Button>
  );
}

export function Chat({ ticketId, onClose }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [systemStats, setSystemStats] = useState(null);
  const [showQuickActions, setShowQuickActions] = useState(true);
  const [followUpTicketId, setFollowUpTicketId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const containerRef = useRef(null);

  const fetchSystemStats = useCallback(async () => {
    try {
      const [metricsRes, healthRes] = await Promise.all([
        api.getMetrics(),
        api.health(),
      ]);
      setSystemStats({
        ...metricsRes.data,
        health: healthRes.data,
      });
    } catch {
      // Silently fail
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    fetchSystemStats();
    const refreshAfterReconnect = (event) => {
      if (event.detail?.view === 'chat') fetchSystemStats();
    };
    window.addEventListener('projectk:reconnected', refreshAfterReconnect);
    return () => window.removeEventListener('projectk:reconnected', refreshAfterReconnect);
  }, [fetchSystemStats]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  const sendMessage = useCallback(async (message) => {
    const userMessage = message.trim();
    if (!userMessage || isLoading) return;

    setMessages((prev) => [...prev, { role: 'user', content: userMessage, timestamp: Date.now() }]);
    setInput('');
    setShowQuickActions(false);
    setIsLoading(true);

    try {
      const response = await api.chat(userMessage, ticketId || followUpTicketId || undefined);
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: response.data.answer,
        ticketIds: response.data.ticket_ids,
        timestamp: Date.now()
      }]);
    } catch {
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        error: true,
        timestamp: Date.now()
      }]);
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, ticketId, followUpTicketId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleQuickAction = (query) => {
    sendMessage(query);
  };

  const handleTicketClick = (id) => {
    setFollowUpTicketId(id);
    sendMessage(`Tell me about ticket #${id}`);
  };

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Silently fail
    }
  };

  const clearChat = () => {
    setMessages([]);
    setShowQuickActions(true);
    setFollowUpTicketId(null);
    fetchSystemStats();
  };

  const exportChat = () => {
    const chatText = messages.map(m =>
      `${m.role === 'user' ? 'You' : 'AI'}: ${m.content}`
    ).join('\n\n');
    const blob = new Blob([chatText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-gray-950 max-w-3xl w-full mx-auto h-[85vh] max-h-[85vh] rounded-2xl shadow-2xl border border-border overflow-hidden animate-slide-in"
      role="dialog"
      aria-label="AI Assistant"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border/50 sticky top-0 bg-white/80 dark:bg-gray-950/80 backdrop-blur-xl z-10">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary via-purple-600 to-blue-600 flex items-center justify-center shadow-lg">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <div className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-green-500 border-2 border-white dark:border-gray-950" />
          </div>
          <div>
            <h2 className="font-semibold text-text dark:text-white">AI Assistant</h2>
            <p className="text-xs text-text-muted dark:text-gray-400">
              {systemStats
                ? `${systemStats.total_tickets} tickets • ${systemStats.open_tickets} open • ${systemStats.overdue} overdue`
                : 'Ask about tickets, get summaries, find patterns'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-xl"
            onClick={() => setShowStats(!showStats)}
            aria-label="Toggle system stats"
          >
            <BarChart2 className={cn('w-4 h-4', showStats && 'text-primary')} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-xl"
            onClick={exportChat}
            aria-label="Export chat"
            disabled={messages.length === 0}
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-xl"
            onClick={clearChat}
            aria-label="Clear chat"
            disabled={messages.length === 0 && !isLoading}
          >
            <X className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-xl"
            onClick={onClose}
            aria-label="Close chat"
          >
            <MessageSquare className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Stats Panel */}
      {showStats && systemStats && (
        <div className="border-b border-border/50 bg-white/50 dark:bg-gray-900/50 backdrop-blur-xl p-4 animate-slide-down">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-medium text-text dark:text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              System Overview
            </h3>
            <span className={cn(
              'flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium',
              systemStats.health.api === 'ok'
                ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
            )}>
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              {systemStats.health.api === 'ok' ? 'API Online' : 'API Offline'}
              {systemStats.health.qwen_available && (
                <>
                  <span className="mx-1">·</span>
                  <span>Local AI Ready</span>
                </>
              )}
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatsCard
              icon={Database}
              label="Total Tickets"
              value={systemStats.total_tickets}
              color={{ bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-600 dark:text-blue-400' }}
            />
            <StatsCard
              icon={AlertTriangle}
              label="Overdue"
              value={systemStats.overdue}
              color={{ bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-600 dark:text-red-400' }}
            />
            <StatsCard
              icon={Users}
              label="Near Breach"
              value={systemStats.near_breach}
              color={{ bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-600 dark:text-amber-400' }}
            />
            <StatsCard
              icon={Filter}
              label="Duplicates Blocked"
              value={systemStats.duplicates_blocked}
              color={{ bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-600 dark:text-green-400' }}
            />
          </div>
        </div>
      )}

      {/* Messages */}
      <div
        className="flex-1 overflow-y-auto p-4 space-y-4"
        role="log"
        aria-live="polite"
        style={{ scrollBehavior: 'smooth' }}
      >
        {messages.length === 0 && showQuickActions && (
          <div className="animate-fade-in py-8">
            <div className="text-center mb-6">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-primary/20 to-purple-600/20 flex items-center justify-center mb-4">
                <Sparkles className="w-8 h-8 text-primary" />
              </div>
              <h3 className="text-lg font-semibold text-text dark:text-white mb-1">How can I help?</h3>
              <p className="text-text-muted dark:text-gray-400 text-sm">
                Ask me anything about your tickets, emails, or system status
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
              {QUICK_ACTIONS.map((action) => (
                <QuickActionButton
                  key={action.label}
                  action={action}
                  onClick={handleQuickAction}
                  disabled={isLoading}
                />
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-border/50">
              <p className="text-xs text-text-muted dark:text-gray-500 text-center">
                Tip: Ask follow-up questions like "Summarize ticket #5" or "Generate reply for ticket #12"
              </p>
            </div>
          </div>
        )}

        {messages.map((msg, idx) => (
          <MessageBubble
            key={idx}
            message={msg}
            index={idx}
            onTicketClick={handleTicketClick}
            onCopy={handleCopy}
            now={now}
          />
        ))}

        <div ref={messagesEndRef} />

        {isLoading && <TypingIndicator />}

        {followUpTicketId && !isLoading && messages.length > 0 && (
          <div className="animate-slide-up">
            <div className="flex items-center gap-2 p-3 bg-primary/5 border border-primary/20 rounded-xl">
              <Info className="w-4 h-4 text-primary" />
              <span className="text-sm text-primary-dark dark:text-primary-light">
                Currently viewing ticket <strong>#{followUpTicketId}</strong>. Ask follow-up questions or click a ticket link to switch.
              </span>
              <Button
                variant="ghost"
                size="xs"
                className="ml-auto h-6 px-2"
                onClick={() => setFollowUpTicketId(null)}
              >
                Clear
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="border-t border-border/50 bg-white/80 dark:bg-gray-950/80 backdrop-blur-xl p-4 sticky bottom-0">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {showQuickActions && messages.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {QUICK_ACTIONS.slice(0, 4).map((action) => (
                <QuickActionButton
                  key={action.label}
                  action={action}
                  onClick={handleQuickAction}
                  disabled={isLoading}
                />
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            <div className="flex-1 relative">
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={followUpTicketId ? `Ask about ticket #${followUpTicketId}...` : 'Ask about tickets, emails, or system...'}
                disabled={isLoading}
                className="pr-12 bg-white dark:bg-gray-800 border-border/50 focus:border-primary/50 focus:ring-primary/20"
                rows={1}
                maxRows={4}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-2 bottom-2 h-8 w-8 rounded-xl hover:bg-primary/10 text-text-muted"
                onClick={() => {}}
                disabled
              >
                <Mic2 className="w-4 h-4" />
              </Button>
            </div>
            <Button
              type="submit"
              loading={isLoading}
              disabled={!input.trim() || isLoading}
              className="h-11 w-11 rounded-xl bg-gradient-to-br from-primary to-purple-600 hover:from-primary/90 hover:to-purple-700 shadow-lg hover:shadow-xl transition-all duration-200"
              aria-label="Send message"
            >
              <Send className="w-5 h-5 text-white" />
            </Button>
          </div>

          <p className="text-xs text-text-muted dark:text-gray-500 text-center">
            Press Enter to send • Shift+Enter for new line • AI uses local qwen2.5:3b model
          </p>
        </form>
      </div>
    </div>
  );
}
