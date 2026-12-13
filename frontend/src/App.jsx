import { useState, useCallback, useEffect, useRef } from 'react';
import { Layout } from './components/Layout';
import { Board } from './components/Board';
import { Dashboard } from './components/Dashboard';
import { Chat } from './components/Chat';
import { SettingsPage } from './components/Settings';
import { MetricEmailView } from './components/MetricEmailView';
import api from './api';

function App() {
  const [activeView, setActiveView] = useState('board');
  const activeViewRef = useRef(activeView);
  const wasConnectedRef = useRef(null);
  const [visitedViews, setVisitedViews] = useState(() => new Set(['board']));
  const [apiConnected, setApiConnected] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [chatTicketId, setChatTicketId] = useState(null);
  const [boardFilters, setBoardFilters] = useState({});
  const [selectedMetric, setSelectedMetric] = useState('total_tickets');

  const navigateTo = useCallback((view) => {
    setVisitedViews((current) => current.has(view) ? current : new Set([...current, view]));
    activeViewRef.current = view;
    setActiveView(view);
  }, []);

  useEffect(() => {
    let active = true;
    const checkApi = async () => {
      try {
        await api.health();
        if (active) {
          if (wasConnectedRef.current === false) {
            window.dispatchEvent(new CustomEvent('projectk:reconnected', {
              detail: { view: activeViewRef.current },
            }));
          }
          wasConnectedRef.current = true;
          setApiConnected(true);
        }
      } catch {
        if (active) {
          wasConnectedRef.current = false;
          setApiConnected(false);
        }
      }
    };
    const markOffline = () => {
      wasConnectedRef.current = false;
      setApiConnected(false);
    };

    checkApi();
    const interval = setInterval(checkApi, 15000);
    window.addEventListener('online', checkApi);
    window.addEventListener('offline', markOffline);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('online', checkApi);
      window.removeEventListener('offline', markOffline);
    };
  }, []);

  const handleOpenTicket = useCallback((ticket) => {
    api.getTicket(ticket.id)
      .then(({ data }) => setSelectedTicket(data))
      .catch((error) => console.error('Failed to load ticket details:', error));
  }, []);

  const refreshSelectedTicket = useCallback(async (ticketId) => {
    const { data } = await api.getTicket(ticketId);
    setSelectedTicket((current) => current?.id === ticketId ? data : current);
    return data;
  }, []);

  const handleOpenChat = useCallback((ticketId) => {
    setChatTicketId(ticketId);
    setShowChat(true);
  }, []);

  const handleCloseChat = useCallback(() => {
    setShowChat(false);
    setChatTicketId(null);
    navigateTo('board');
  }, [navigateTo]);

  const handleFilterByUrgency = useCallback((urgency) => {
    setBoardFilters(prev => ({ ...prev, urgency }));
    navigateTo('board');
  }, [navigateTo]);

  const handleFilterByCategory = useCallback((category) => {
    setBoardFilters(prev => ({ ...prev, category }));
    navigateTo('board');
  }, [navigateTo]);

  const handleFilterByStatus = useCallback((status) => {
    setBoardFilters(prev => ({ ...prev, status }));
    navigateTo('board');
  }, [navigateTo]);

  const handleSelectMetric = useCallback((metric) => {
    setSelectedMetric(metric);
    navigateTo('metric_details');
  }, [navigateTo]);

  const renderContent = (view) => {
    switch (view) {
      case 'dashboard':
        return (
          <Dashboard
            onSelectMetric={handleSelectMetric}
            onFilterByUrgency={handleFilterByUrgency}
            onFilterByCategory={handleFilterByCategory}
            onFilterByStatus={handleFilterByStatus}
          />
        );
      case 'board':
        return (
          <Board
            onOpenTicket={handleOpenTicket}
            onOpenChat={handleOpenChat}
            initialFilters={boardFilters}
          />
        );
      case 'chat':
        return (
          <Chat
            ticketId={chatTicketId}
            onClose={handleCloseChat}
          />
        );
      case 'settings':
        return <SettingsPage />;
      case 'metric_details':
        return <MetricEmailView
          key={selectedMetric}
          metric={selectedMetric}
          onBack={() => navigateTo('dashboard')}
          onOpenTicket={handleOpenTicket}
        />;
      default:
        return <Board onOpenTicket={handleOpenTicket} onOpenChat={handleOpenChat} initialFilters={boardFilters} />;
    }
  };

  return (
    <Layout activeTab={activeView} onNavigate={navigateTo}>
      <div className="h-screen flex flex-col">
        <header className="h-16 px-6 border-b border-border bg-surface/80 backdrop-blur-sm sticky top-0 z-10 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-text">
              {activeView === 'dashboard' && 'Dashboard'}
              {activeView === 'board' && 'Board'}
              {activeView === 'chat' && 'AI Chat'}
              {activeView === 'settings' && 'Settings'}
              {activeView === 'metric_details' && 'Ticket Emails'}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <div className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm ${apiConnected === true ? 'bg-green-50 text-green-700' : apiConnected === false ? 'bg-red-50 text-red-700' : 'bg-gray-50 text-text-muted'}`}>
              <span className={`w-2 h-2 rounded-full ${apiConnected === true ? 'bg-green-500' : apiConnected === false ? 'bg-red-500' : 'bg-gray-400'}`} />
              <span>{apiConnected === true ? 'API Connected' : apiConnected === false ? 'API Disconnected' : 'Checking API'}</span>
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-hidden">
          {Array.from(visitedViews, (view) => (
            <div key={view} className={activeView === view ? 'h-full' : 'hidden'}>
              {renderContent(view)}
            </div>
          ))}
        </main>
      </div>

      {showChat && (
        <Chat
          ticketId={chatTicketId}
          onClose={handleCloseChat}
        />
      )}

      {selectedTicket && (
        <TicketDrawer
          ticket={selectedTicket}
          onClose={() => setSelectedTicket(null)}
          onUpdate={async (id, data) => {
            await api.updateTicket(id, data);
            await refreshSelectedTicket(id);
          }}
          onReplyDraft={async (id) => {
            const response = await api.generateReplyDraft(id);
            await refreshSelectedTicket(id);
            return response;
          }}
          onSuggestion={(id, action) => api.runSuggestion(id, action)}
          onChat={(ticketId) => {
            setSelectedTicket(null);
            setChatTicketId(ticketId);
            setShowChat(true);
          }}
        />
      )}
    </Layout>
  );
}

// Need to import TicketDrawer
import { TicketDrawer } from './components/TicketDrawer';

export default App;
