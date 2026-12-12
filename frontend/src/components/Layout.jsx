import { useState, useEffect } from 'react';
import { BarChart3, Kanban, Bot, Settings, ChevronLeft, ChevronRight, Sparkles, Shield, Zap, Keyboard, HelpCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import api from '../api';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3, desc: 'Overview & analytics', shortcut: '1' },
  { id: 'board', label: 'Board', icon: Kanban, desc: 'Kanban workflow', shortcut: '2' },
  { id: 'chat', label: 'AI Assistant', icon: Bot, desc: 'Chat with your data', shortcut: '3' },
];

const SHORTCUTS_HELP = [
  { key: '⌘K /', desc: 'Focus search (Board)' },
  { key: '1 / 2 / 3', desc: 'Switch tabs: Dashboard / Board / AI Assistant' },
  { key: 'Esc', desc: 'Close modals, drawers, panels' },
  { key: '?', desc: 'Show this help' },
  { key: 'Enter', desc: 'Open selected ticket (Board)' },
  { key: 'Drag & Drop', desc: 'Move tickets between columns (Board)' },
];

export function Layout({ children, activeTab = 'board', onNavigate }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [stats, setStats] = useState(null);
  const [showShortcuts, setShowShortcuts] = useState(false);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const { data } = await api.getMetrics();
        setStats(data);
      } catch {
        // Silently fail
      }
    };
    fetchStats();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't trigger shortcuts when typing in inputs
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;

      // 1/2/3 for tab switching
      if (e.key === '1') onNavigate?.('dashboard');
      if (e.key === '2') onNavigate?.('board');
      if (e.key === '3') onNavigate?.('chat');

      // ? for shortcuts help
      if (e.key === '?' && e.shiftKey) {
        e.preventDefault();
        setShowShortcuts(true);
      }

      // Escape closes shortcuts modal
      if (e.key === 'Escape') {
        setShowShortcuts(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onNavigate]);

  return (
    <div className="min-h-screen bg-bg flex">
      <aside
        className={cn(
          'fixed left-0 top-0 z-40 h-screen bg-surface border-r border-border transition-all duration-300 flex flex-col',
          sidebarOpen ? 'w-72' : 'w-22'
        )}
      >
        {/* Logo & Header */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-border">
          {sidebarOpen && (
            <div className="flex items-center gap-3">
              <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-primary via-purple-600 to-blue-600 flex items-center justify-center shadow-lg shadow-primary/25">
                <Sparkles className="w-5 h-5 text-white" />
                <span className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-success border-2 border-surface" />
              </div>
              <div>
                <span className="font-bold text-lg text-text">Project K</span>
                <div className="text-[10px] text-text-muted font-medium">Smart Email Triage</div>
              </div>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="text-text-muted hover:text-text hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg"
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
          </Button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate?.(item.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all duration-200',
                  'focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2',
                  isActive
                    ? 'bg-gradient-to-r from-primary to-purple-600 text-white shadow-lg shadow-primary/25'
                    : 'text-text-muted hover:text-text hover:bg-surface-hover dark:hover:bg-gray-800'
                )}
                title={sidebarOpen ? undefined : item.label}
                style={{ transform: isActive ? 'scale(1.01)' : 'scale(1)' }}
              >
                <div className={cn(
                  'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-all duration-200',
                  isActive
                    ? 'bg-white/20 backdrop-blur-sm'
                    : 'bg-gray-100 dark:bg-gray-800'
                )}>
                  <Icon className={cn('w-5 h-5', isActive ? 'text-white' : 'text-text-muted')} />
                </div>
                {sidebarOpen && (
                  <div className="flex-1 text-left min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium truncate block">{item.label}</span>
                      {item.shortcut && (
                        <kbd className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/10 dark:bg-white/5 border border-white/10 text-white/70 ml-auto">
                          {item.shortcut}
                        </kbd>
                      )}
                    </div>
                    <span className="text-xs truncate block opacity-75">{item.desc}</span>
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* Stats Summary in Sidebar */}
        {sidebarOpen && stats && (
          <div className="p-4 border-t border-border bg-gradient-to-b from-transparent to-surface">
            <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3 px-1">Live Stats</div>
            <div className="space-y-2">
              <div className="flex items-center justify-between p-2 rounded-lg bg-surface-hover">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-primary-light flex items-center justify-center">
                    <Shield className="w-4 h-4 text-primary" />
                  </div>
                  <span className="text-sm font-medium text-text">Open</span>
                </div>
                <span className="font-bold text-primary text-lg">{stats.open_tickets}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-surface-hover">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-danger-light flex items-center justify-center">
                    <Zap className="w-4 h-4 text-danger" />
                  </div>
                  <span className="text-sm font-medium text-text">Overdue</span>
                </div>
                <span className="font-bold text-danger text-lg">{stats.overdue}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-surface-hover">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-warning-light flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-warning" />
                  </div>
                  <span className="text-sm font-medium text-text">Near Breach</span>
                </div>
                <span className="font-bold text-warning text-lg">{stats.near_breach}</span>
              </div>
            </div>
          </div>
        )}

        {/* Settings Button */}
        <div className="p-3 border-t border-border">
          {sidebarOpen && (
            <div className="text-xs text-text-muted px-3 mb-2 uppercase tracking-wider">Settings</div>
          )}
          <button
            onClick={() => onNavigate?.('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={cn(
              'w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all duration-200',
              activeTab === 'settings'
                ? 'bg-gradient-to-r from-primary to-purple-600 text-white shadow-lg shadow-primary/25'
                : 'text-text-muted hover:text-text hover:bg-surface-hover dark:hover:bg-gray-800'
            )}
            title={sidebarOpen ? undefined : 'Settings'}
          >
            <div className={cn(
              'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-all duration-200',
              activeTab === 'settings'
                ? 'bg-white/20 backdrop-blur-sm'
                : 'bg-gray-100 dark:bg-gray-800'
            )}>
              <Settings className={cn('w-5 h-5', activeTab === 'settings' ? 'text-white' : 'text-text-muted')} />
            </div>
            {sidebarOpen && <span className="font-medium">Settings</span>}
          </button>

          {/* Keyboard Shortcuts Help Button */}
          {sidebarOpen && (
            <div className="p-3 border-t border-border">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start gap-3 text-text-muted hover:text-text"
                onClick={() => setShowShortcuts(true)}
                aria-label="Keyboard shortcuts"
              >
                <Keyboard className="w-4 h-4" />
                <span className="font-medium">Shortcuts</span>
                <HelpCircle className="w-4 h-4 ml-auto opacity-50" />
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Shortcuts Help Modal */}
      <Modal
        isOpen={showShortcuts}
        onClose={() => setShowShortcuts(false)}
        title="Keyboard Shortcuts"
        size="sm"
      >
        <div className="space-y-3">
          {SHORTCUTS_HELP.map((shortcut, idx) => (
            <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-surface-hover border border-border">
              <span className="text-sm text-text">{shortcut.desc}</span>
              <kbd className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-border text-text font-mono text-xs font-medium">
                {shortcut.key}
              </kbd>
            </div>
          ))}
        </div>
      </Modal>

      <main
        className={cn(
          'flex-1 flex flex-col min-w-0 transition-all duration-300',
          sidebarOpen ? 'ml-72' : 'ml-22'
        )}
      >
        {children}
      </main>
    </div>
  );
}