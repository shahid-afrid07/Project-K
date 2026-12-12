import { useState, useRef } from 'react';
import { Upload, FileText, Send, X, CheckCircle, AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Input, Textarea } from './ui/Input';
import { Card, CardContent } from './ui/Card';
import { Modal } from './ui/Modal';
import api from '../api';

export function IngestPanel({ onSuccess, onLoadSample, onClose, onOpenTicket }) {
  const [mode, setMode] = useState('paste');
  const [pasteFormat, setPasteFormat] = useState('fields');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [rawText, setRawText] = useState('');
  const [file, setFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [showResult, setShowResult] = useState(false);
  const fileInputRef = useRef(null);

  const handlePasteSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setResult(null);

    try {
      let response;
      if (pasteFormat === 'raw') {
        if (!rawText.trim()) {
          setResult({ success: false, message: 'Paste the email text before submitting' });
          return;
        }
        response = await api.ingestEmail({ raw_text: rawText });
      } else {
        if (!senderEmail.trim() || (!subject.trim() && !body.trim())) {
          setResult({ success: false, message: 'Please provide sender email and subject or body' });
          return;
        }
        response = await api.ingestEmail({ sender_name: senderName, sender_email: senderEmail, subject, body });
      }
      setResult({ success: true, message: `Email ${response.data.outcome}`, ticketId: response.data.ticket_id });
      onSuccess?.();
      if (pasteFormat === 'raw') setRawText('');
      else { setSenderName(''); setSenderEmail(''); setSubject(''); setBody(''); }
    } catch (err) {
      setResult({ success: false, message: err.response?.data?.detail || 'Failed to ingest email' });
    } finally {
      setIsLoading(false);
      setShowResult(true);
    }
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setIsLoading(true);
    setResult(null);

    try {
      const response = await api.uploadFile(file);
      const data = response.data;
      const errors = data.errors || [];
      setResult({
        success: errors.length === 0,
        message: `Processed ${data.processed} emails: ${data.created} created, ${data.merged} merged, ${data.duplicates} duplicates${errors.length ? `; ${errors.length} rows failed` : ''}`,
        details: data,
        ticketIds: [...new Set(data.ticket_ids || [])]
      });
      if (data.created || data.merged || data.duplicates) onSuccess?.();
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setResult({ success: false, message: err.response?.data?.detail || 'Failed to upload file' });
    } finally {
      setIsLoading(false);
      setShowResult(true);
    }
  };

  const handleLoadSample = async () => {
    setIsLoading(true);
    setResult(null);

    try {
      const response = await api.loadSample();
      const data = response.data;
      setResult({
        success: true,
        message: `Loaded sample inbox: ${data.processed} processed, ${data.created} created, ${data.merged} merged, ${data.duplicates} duplicates`,
        details: data
      });
      onLoadSample?.();
      onSuccess?.();
    } catch (err) {
      setResult({ success: false, message: err.response?.data?.detail || 'Failed to load sample' });
    } finally {
      setIsLoading(false);
      setShowResult(true);
    }
  };

  const handleSelectedFile = (f) => {
    if (f) {
      if (!/\.(csv|json)$/i.test(f.name)) {
        setFile(null);
        setResult({ success: false, message: 'Only CSV and JSON files are supported' });
        setShowResult(true);
        return;
      }
      setFile(f);
      setResult(null);
    }
  };

  const handleFileChange = (e) => handleSelectedFile(e.target.files?.[0]);

  return (
    <div className="space-y-4">
      <Card padding="p-0">
        <div className="border-b border-border">
          <div className="flex items-center">
          <nav className="flex flex-1 gap-1 p-1" aria-label="Ingestion mode">
            <button
              onClick={() => setMode('paste')}
              className={cn(
                'flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                mode === 'paste'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-text-muted hover:text-text hover:bg-gray-100'
              )}
            >
              Paste Email
            </button>
            <button
              onClick={() => setMode('upload')}
              className={cn(
                'flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                mode === 'upload'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-text-muted hover:text-text hover:bg-gray-100'
              )}
            >
              Upload File
            </button>
          </nav>
          {onClose && <button type="button" onClick={onClose} aria-label="Close email intake" title="Close" className="m-2 rounded-md p-2 text-text-muted hover:bg-gray-100 hover:text-text"><X className="h-4 w-4" /></button>}
          </div>
        </div>

        <CardContent className="p-4">
          {mode === 'paste' && (
            <form onSubmit={handlePasteSubmit} className="space-y-4">
              <div className="flex gap-2" role="group" aria-label="Email entry format">
                <Button type="button" size="sm" variant={pasteFormat === 'fields' ? 'primary' : 'secondary'} onClick={() => setPasteFormat('fields')}>Email fields</Button>
                <Button type="button" size="sm" variant={pasteFormat === 'raw' ? 'primary' : 'secondary'} onClick={() => setPasteFormat('raw')}>Paste full email</Button>
              </div>
              {pasteFormat === 'raw' ? (
                <Textarea
                  label="Email text"
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste the complete email here. Include From and Subject headers if available."
                  rows={8}
                />
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input label="Sender Name" value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="John Doe" />
                    <Input label="Sender Email" type="email" value={senderEmail} onChange={(e) => setSenderEmail(e.target.value)} placeholder="john@example.com" />
                  </div>
                  <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" />
                  <Textarea label="Body" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Email body content..." rows={5} />
                </>
              )}
              <div className="pt-2">
                <Button type="submit" loading={isLoading} className="w-full md:w-auto">
                  <Send className="w-4 h-4 mr-1" />
                  Ingest Email
                </Button>
              </div>
            </form>
          )}

          {mode === 'upload' && (
            <form onSubmit={handleFileUpload} className="space-y-4">
              <div
                className="border-2 border-dashed border-border rounded-xl p-8 text-center hover:border-primary/50 transition-colors"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  handleSelectedFile(event.dataTransfer.files?.[0]);
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json"
                  onChange={handleFileChange}
                  className="hidden"
                  id="file-upload"
                />
                <label htmlFor="file-upload" className="cursor-pointer">
                  <Upload className="w-12 h-12 mx-auto text-text-light mb-3" />
                  <p className="text-text mb-1">Drag & drop a CSV or JSON file here, or click to browse</p>
                  <p className="text-sm text-text-muted">Headers: sender_name, sender_email, subject, body, received_at</p>
                </label>
                {file && (
                  <div className="mt-4 p-3 bg-primary-light border border-primary/20 rounded-lg text-left">
                    <p className="font-medium text-primary-dark flex items-center gap-2">
                      <FileText className="w-5 h-5" />
                      {file.name} ({(file.size / 1024).toFixed(1)} KB)
                    </p>
                  </div>
                )}
              </div>
              <div className="pt-2">
                <Button
                  type="submit"
                  loading={isLoading}
                  disabled={!file}
                  className="w-full md:w-auto"
                >
                  <Upload className="w-4 h-4 mr-1" />
                  Upload & Process
                </Button>
              </div>
            </form>
          )}

          <div className="pt-4 border-t border-border">
            <Button
              variant="outline"
              onClick={handleLoadSample}
              loading={isLoading}
              className="w-full"
            >
              <FileText className="w-4 h-4 mr-1" />
              Load Sample Inbox (32 emails)
            </Button>
          </div>
        </CardContent>
      </Card>

      {showResult && result && (
        <Modal
          isOpen={showResult}
          onClose={() => setShowResult(false)}
          title={result.success ? 'Success' : 'Error'}
          size={result.ticketId || result.ticketIds?.length ? 'md' : 'sm'}
        >
          <div className={cn('flex items-center gap-3 p-2 rounded-lg', result.success ? 'bg-success-light text-success' : 'bg-danger-light text-danger')}>
            {result.success ? <CheckCircle className="w-6 h-6 flex-shrink-0" /> : <AlertCircle className="w-6 h-6 flex-shrink-0" />}
            <p className="text-sm">{result.message}</p>
          </div>
          {(result.ticketId || result.ticketIds?.length > 0) && (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-medium text-text">Saved email details</p>
              <p className="text-sm text-text-muted">Open a ticket to view its email thread, sender, category, urgency, team, and SLA deadline.</p>
              <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
                {(result.ticketId ? [result.ticketId] : result.ticketIds).map((ticketId) => (
                  <Button
                    key={ticketId}
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setShowResult(false);
                      onClose?.();
                      onOpenTicket?.({ id: ticketId });
                    }}
                  >
                    View ticket #{ticketId}
                  </Button>
                ))}
              </div>
            </div>
          )}
              {result.details?.errors?.length > 0 && (
            <ul className="mt-3 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-danger">
              {result.details.errors.map((message, index) => <li key={index}>{message}</li>)}
            </ul>
          )}
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="secondary" onClick={() => setShowResult(false)}>Close</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
