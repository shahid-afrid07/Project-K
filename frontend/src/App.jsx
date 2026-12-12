import { useState, useCallback, useEffect } from 'react';
import { Layout } from './components/Layout';
import { Board } from './components/Board';
import { Dashboard } from './components/Dashboard';
import { Chat } from './components/Chat';
import { SettingsPage } from './components/Settings';
import { MetricEmailView } from './components/MetricEmailView';
import api from './api';

function App() {
  const [activeView, setActiveView] = useState('board');
  const [apiConnected, setApiConnected] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [chatTicketId, setChatTicketId] = useState(null);
  const [boardFilters, setBoardFilters] = useState({});
  const [selectedMetric, setSelectedMetric] = useState('total_tickets');

  useEffect(() => {
    let active = true;
    const checkApi = async () => {
      try {
        await api.health();
        if (active) setApiConnected(true);
      } catch {
        if (active) setApiConnected(false);
      }
    };

    checkApi();
    const interval = setInterval(checkApi, 15000);
    return () => {
      active = false;
      clearInterval(interval);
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
    setActiveView('board');
  }, []);

  const handleFilterByUrgency = useCallback((urgency) => {
    setBoardFilters(prev => ({ ...prev, urgency }));
    setActiveView('board');
  }, []);

  const handleFilterByCategory = useCallback((category) => {
    setBoardFilters(prev => ({ ...prev, category }));
    setActiveView('board');
  }, []);

  const handleFilterByStatus = useCallback((status) => {
    setBoardFilters(prev => ({ ...prev, status }));
    setActiveView('board');
  }, []);

  const handleSelectMetric = useCallback((metric) => {
    setSelectedMetric(metric);
    setActiveView('metric_details');
  }, []);

  const renderContent = () => {
    switch (activeView) {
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
          onBack={() => setActiveView('dashboard')}
          onOpenTicket={handleOpenTicket}
        />;
      default:
        return <Board onOpenTicket={handleOpenTicket} onOpenChat={handleOpenChat} initialFilters={boardFilters} />;
    }
  };

  return (
    <Layout activeTab={activeView} onNavigate={setActiveView}>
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
          {renderContent()}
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
