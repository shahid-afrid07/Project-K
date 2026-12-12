import { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Bot, User, MessageSquare } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import api from '../api';

export function Chat({ ticketId, onClose }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const sendMessage = async (message) => {
    const userMessage = message.trim();
    if (!userMessage || isLoading) return;
    setMessages((prev) => [...prev, { role: 'user', content: userMessage }]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await api.chat(userMessage, ticketId || undefined);
      setMessages((prev) => [...prev, { role: 'assistant', content: response.data.answer, ticketIds: response.data.ticket_ids }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.', error: true }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleQuickQuestion = async (question) => {
    await sendMessage(question);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white max-w-2xl w-full mx-auto h-[80vh] max-h-[80vh]">
      <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-white z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
            <Bot className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="font-semibold text-text">AI Assistant</h2>
            <p className="text-xs text-text-muted">Ask about tickets, get summaries, find patterns</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <MessageSquare className="w-5 h-5" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4" role="log" aria-live="polite">
        {messages.length === 0 && (
          <div className="text-center py-12 text-text-muted">
            <Bot className="w-12 h-12 mx-auto text-text-light mb-4" />
            <p className="text-text mb-2">Ask me anything about your emails</p>
            <p className="text-sm">Try: "What are the critical bugs?" or "Summarize ticket #5"</p>
          </div>
        )}

        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={cn(
              'flex gap-3',
              msg.role === 'user' && 'justify-end'
            )}
          >
            <div
              className={cn(
                'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-medium',
                msg.role === 'user'
                  ? 'bg-primary text-white'
                  : 'bg-gray-100 text-text'
              )}
            >
              {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>
            <div
              className={cn(
                'max-w-[80%] rounded-2xl px-4 py-2',
                msg.role === 'user'
                  ? 'bg-primary text-white rounded-br-md'
                  : 'bg-gray-100 text-text rounded-bl-md'
              )}
            >
              <p className="whitespace-pre-wrap">{msg.content}</p>
              {msg.ticketIds?.length && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {msg.ticketIds.slice(0, 5).map((id) => (
                    <span
                      key={id}
                      className="px-2 py-0.5 bg-white/20 rounded text-xs font-mono cursor-pointer hover:underline"
                    >
                      #{id}
                    </span>
                  ))}
                  {msg.ticketIds.length > 5 && (
                    <span className="px-2 py-0.5 bg-white/20 rounded text-xs text-white/70">
                      +{msg.ticketIds.length - 5} more
                    </span>
                  )}
                </div>
              )}
              {msg.error && <p className="text-red-500 text-xs mt-1">Error occurred</p>}
            </div>
          </div>
        ))}

        <div ref={messagesEndRef} />

        {isLoading && (
          <div className="flex gap-3 justify-start">
            <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
              <Bot className="w-4 h-4 text-text" />
            </div>
            <div className="bg-gray-100 rounded-2xl rounded-bl-md px-4 py-2 flex items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="text-text-muted">Thinking...</span>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-border bg-white sticky bottom-0">
        <div className="flex flex-wrap gap-2 mb-3">
          {[
            'What are the critical bugs?',
            'Show me overdue tickets',
            'Summarize ticket #1',
            'Which refunds need senior review?',
            'Find similar issues',
          ].map((q) => (
            <Button
              key={q}
              size="sm"
              variant="ghost"
              onClick={() => handleQuickQuestion(q)}
              disabled={isLoading}
              className="text-xs"
            >
              {q}
            </Button>
          ))}
        </div>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about tickets..."
            disabled={isLoading}
            className="flex-1"
          />
          <Button type="submit" loading={isLoading} disabled={!input.trim() || isLoading}>
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
