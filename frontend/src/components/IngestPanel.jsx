import { useState, useRef, useEffect } from 'react';
import { Upload, FileText, Send, X, CheckCircle, AlertCircle, Loader2, Trash2, Pause, Mail } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/Button';
import { Input, Textarea } from './ui/Input';
import { Card, CardContent } from './ui/Card';
import { Modal } from './ui/Modal';
import api from '../api';

// Category colors for animation
const CATEGORY_COLORS = {
  bug: '#ef4444',
  refund: '#3b82f6',
  inquiry: '#8b5cf6',
  spam: '#94a3b8',
};

const CATEGORY_LABELS = {
  bug: 'Bug',
  refund: 'Refund',
  inquiry: 'Inquiry',
  spam: 'Spam',
};

// Animated email particle component
function EmailParticle({ category, delay = 0, onComplete }) {
  const [position, setPosition] = useState({ x: 0, y: 0, scale: 0.3, opacity: 0, rotation: 0 });
  const [phase, setPhase] = useState('start'); // start -> fly -> land -> done
  const elementRef = useRef(null);

  useEffect(() => {
    const timeout = setTimeout(() => {
      // Phase 1: Appear and fly up
      setPhase('fly');
      setPosition({ x: 0, y: -150, scale: 1, opacity: 1, rotation: (Math.random() - 0.5) * 30 });

      // Phase 2: Fly to category column
      setTimeout(() => {
        const categoryIndex = ['bug', 'refund', 'inquiry', 'spam'].indexOf(category);
        const targetX = (categoryIndex - 1.5) * 120; // Spread across 4 columns
        setPhase('land');
        setPosition(prev => ({ ...prev, x: targetX, y: -200, rotation: 0 }));

        // Phase 3: Land and pulse
        setTimeout(() => {
          setPhase('done');
          setPosition(prev => ({ ...prev, y: 0, scale: 1.2 }));
          setTimeout(() => {
            setPosition(prev => ({ ...prev, scale: 1, opacity: 0 }));
            setTimeout(() => onComplete?.(), 300);
          }, 200);
        }, 400);
      }, 600);
    }, delay);

    return () => clearTimeout(timeout);
  }, [delay, category, onComplete]);

  const color = CATEGORY_COLORS[category] || '#64748b';

  return (
    <div
      ref={elementRef}
      className="fixed pointer-events-none z-50"
      style={{
        transform: `translate(${position.x}px, ${position.y}px) scale(${position.scale}) rotate(${position.rotation}deg)`,
        opacity: position.opacity,
        transition: phase === 'fly' ? 'all 600ms cubic-bezier(0.25, 0.46, 0.45, 0.94)' :
                   phase === 'land' ? 'all 400ms cubic-bezier(0.34, 1.56, 0.64, 1)' :
                   phase === 'done' ? 'all 300ms ease-out' : 'none',
        willChange: 'transform, opacity',
      }}
    >
      <div className="flex flex-col items-center gap-1">
        <div
          className="w-8 h-8 rounded-lg shadow-lg flex items-center justify-center"
          style={{ backgroundColor: color, boxShadow: `0 4px 20px ${color}60` }}
        >
          <Mail className="w-4 h-4 text-white" />
        </div>
        <span className="text-xs font-medium text-white/90 drop-shadow-lg whitespace-nowrap">
          {CATEGORY_LABELS[category]}
        </span>
      </div>
    </div>
  );
}

// Category column target indicator
function CategoryTarget({ category, active }) {
  const color = CATEGORY_COLORS[category] || '#64748b';

  return (
    <div className="flex flex-col items-center gap-2 opacity-60 transition-all duration-300" style={{ opacity: active ? 1 : 0.4 }}>
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center border-2 border-dashed transition-all duration-300"
        style={{
          borderColor: active ? color : 'transparent',
          backgroundColor: active ? `${color}15` : 'transparent',
          boxShadow: active ? `0 0 30px ${color}40` : 'none',
        }}
      >
        <Mail className="w-6 h-6" style={{ color }} />
      </div>
      <span className="text-xs font-medium text-text-muted" style={{ color: active ? color : 'inherit' }}>
        {CATEGORY_LABELS[category]}
      </span>
      {active && (
        <div className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: color }} />
      )}
    </div>
  );
}

// Live animation overlay
function LiveUploadAnimation({ progress, onComplete }) {
  const [particles, setParticles] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const animationRef = useRef(null);

  // Generate particles based on progress using actual category breakdown
  useEffect(() => {
    if (!progress || progress.status !== 'processing' || progress.processed === 0) return;

    const newParticles = [];

    // Use actual category breakdown from backend if available
    const categoryBreakdown = progress.category_breakdown || {};
    const totalCreated = progress.created || 0;
    const lastProcessed = animationRef.current?.lastProcessed || 0;
    const newCreated = totalCreated - lastProcessed;
    const batchSize = Math.min(newCreated > 0 ? newCreated : Math.min(progress.processed - lastProcessed, 5), 5);

    animationRef.current = { ...animationRef.current, lastProcessed: progress.processed, lastCreated: totalCreated };

    // Create particles for each category based on actual breakdown
    let particleIndex = 0;
    for (const [category, count] of Object.entries(categoryBreakdown)) {
      // Only create particles for newly created emails in this category
      const prevCount = animationRef.current?.prevCategories?.[category] || 0;
      const newInCategory = Math.min(count - prevCount, 3); // Cap at 3 per batch per category

      for (let i = 0; i < newInCategory; i++) {
        newParticles.push({
          id: `${Date.now()}-${particleIndex}-${Math.random()}`,
          category,
          delay: particleIndex * 150,
        });
        particleIndex++;
      }
    }

    // Store current categories for next comparison
    animationRef.current.prevCategories = { ...categoryBreakdown };

    // If no category breakdown yet, fall back to creating a few generic particles
    if (newParticles.length === 0 && batchSize > 0) {
      for (let i = 0; i < batchSize; i++) {
        const rand = Math.random();
        let category;
        if (rand < 0.5) category = 'bug';
        else if (rand < 0.7) category = 'inquiry';
        else if (rand < 0.85) category = 'refund';
        else category = 'spam';

        newParticles.push({
          id: `${Date.now()}-${i}-${Math.random()}`,
          category,
          delay: i * 150,
        });
      }
    }

    if (newParticles.length > 0) {
      setParticles(prev => [...prev, ...newParticles]);
    }
  }, [progress?.processed, progress?.created, progress?.category_breakdown, progress?.status]);

  // Handle particle completion
  const handleParticleComplete = useCallback((id) => {
    setParticles(prev => prev.filter(p => p.id !== id));
  }, []);

  // Update active category based on recent particles
  useEffect(() => {
    if (particles.length > 0) {
      const latest = particles[particles.length - 1];
      setActiveCategory(latest.category);
      const timeout = setTimeout(() => setActiveCategory(null), 800);
      return () => clearTimeout(timeout);
    }
  }, [particles.length]);

  // Clean up when done
  useEffect(() => {
    if (progress && (progress.status === 'completed' || progress.status === 'failed')) {
      const cleanup = setTimeout(() => {
        setParticles([]);
        onComplete?.();
      }, 2000);
      return () => clearTimeout(cleanup);
    }
  }, [progress?.status, onComplete]);

  if (!progress || progress.status !== 'processing') return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {/* Category targets at top */}
      <div className="absolute top-20 left-1/2 -translate-x-1/2 flex gap-8 z-10">
        {['bug', 'refund', 'inquiry', 'spam'].map(cat => (
          <CategoryTarget key={cat} category={cat} active={activeCategory === cat} />
        ))}
      </div>

      {/* Particles flying from center */}
      <div className="absolute bottom-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        {particles.map((particle) => (
          <EmailParticle
            key={particle.id}
            category={particle.category}
            delay={particle.delay}
            onComplete={() => handleParticleComplete(particle.id)}
          />
        ))}
      </div>

      {/* Progress indicator */}
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-white/90 drop-shadow-lg">
        <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-black/60 backdrop-blur-sm border border-white/10">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
          <span className="font-mono text-lg">{progress.processed} / {progress.total_rows} emails processed</span>
        </div>
        <div className="flex gap-2">
          {['bug', 'refund', 'inquiry', 'spam'].map(cat => (
            <div
              key={cat}
              className="px-2 py-1 rounded-full text-xs font-medium"
              style={{ backgroundColor: `${CATEGORY_COLORS[cat]}30`, color: CATEGORY_COLORS[cat] }}
            >
              {cat.charAt(0).toUpperCase() + cat.slice(1)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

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
  const [now, setNow] = useState(() => Date.now());

  // Live upload state
  const [liveJob, setLiveJob] = useState(null);
  const [liveProgress, setLiveProgress] = useState(null);
  const [eventSource, setEventSource] = useState(null);
  const [useLiveUpload, setUseLiveUpload] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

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

  // Live upload handlers
  const handleLiveUpload = async (e) => {
    e.preventDefault();
    if (!file) return;

    setIsLoading(true);
    setResult(null);
    setLiveJob(null);
    setLiveProgress(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/emails/upload/live', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to start live upload');
      }

      const data = await response.json();
      setLiveJob(data);
      connectToProgress(data.job_id);

    } catch (err) {
      setResult({ success: false, message: err.message || 'Failed to start live upload' });
      setIsLoading(false);
      setShowResult(true);
    }
  };

  const connectToProgress = (jobId) => {
    const es = new EventSource(`/api/emails/upload/progress/${jobId}`);

    es.onmessage = (event) => {
      const progress = JSON.parse(event.data);
      setLiveProgress(progress);

      if (progress.status === 'completed' || progress.status === 'failed' || progress.status === 'cancelled') {
        es.close();
        setEventSource(null);
        setIsLoading(false);

        if (progress.status === 'completed') {
          setResult({
            success: true,
            message: `Completed: ${progress.created} created, ${progress.merged} merged, ${progress.duplicates} duplicates${progress.errors?.length ? `; ${progress.errors.length} errors` : ''}`,
            details: progress,
            ticketIds: []
          });
          onSuccess?.();
        } else if (progress.status === 'failed') {
          setResult({
            success: false,
            message: progress.error_message || 'Live upload failed'
          });
        }
        setShowResult(true);
      }
    };

    es.onerror = () => {
      es.close();
      setEventSource(null);
      if (!liveProgress || liveProgress.status === 'processing') {
        setResult({ success: false, message: 'Connection lost. Check job status in jobs list.' });
        setIsLoading(false);
        setShowResult(true);
      }
    };

    setEventSource(es);
  };

  const cancelLiveJob = () => {
    if (liveJob) {
      fetch(`/api/emails/upload/jobs/${liveJob.id}`, { method: 'DELETE' });
      if (eventSource) {
        eventSource.close();
        setEventSource(null);
      }
      setLiveJob(null);
      setLiveProgress(null);
      setIsLoading(false);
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

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (eventSource) eventSource.close();
    };
  }, [eventSource]);

  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDuration = (startedAt, completedAt) => {
    if (!startedAt) return '—';
    const start = new Date(startedAt).getTime();
    const end = completedAt ? new Date(completedAt).getTime() : now;
    const diff = end - start;
    const seconds = Math.floor(diff / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  };

  return (
    <div className="space-y-4">
      <Card padding="p-0">
        <div className="border-b border-border">
          <div className="flex items-center">
            <nav className="flex flex-1 gap-1 p-1" aria-label="Ingestion mode">
              <button
                onClick={() => { setMode('paste'); setUseLiveUpload(false); }}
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
                onClick={() => { setMode('upload'); setUseLiveUpload(false); }}
                className={cn(
                  'flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                  mode === 'upload' && !useLiveUpload
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-text-muted hover:text-text hover:bg-gray-100'
                )}
              >
                Upload File
              </button>
              <button
                onClick={() => { setMode('upload'); setUseLiveUpload(true); }}
                className={cn(
                  'flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                  mode === 'upload' && useLiveUpload
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-text-muted hover:text-text hover:bg-gray-100'
                )}
              >
                Live Upload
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

          {mode === 'upload' && !useLiveUpload && (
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
                      {file.name} ({formatBytes(file.size)})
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

          {mode === 'upload' && useLiveUpload && (
            <div className="space-y-4">
              {!liveJob && !liveProgress ? (
                <>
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
                      id="file-upload-live"
                    />
                    <label htmlFor="file-upload-live" className="cursor-pointer">
                      <Upload className="w-12 h-12 mx-auto text-text-light mb-3" />
                      <p className="text-text mb-1">Drag & drop a large CSV or JSON file here, or click to browse</p>
                      <p className="text-sm text-text-muted">Headers: sender_name, sender_email, subject, body, received_at</p>
                      <p className="text-sm text-primary mt-2">Best for files with 1000+ rows — processes in background with live progress</p>
                    </label>
                    {file && (
                      <div className="mt-4 p-3 bg-primary-light border border-primary/20 rounded-lg text-left">
                        <p className="font-medium text-primary-dark flex items-center gap-2">
                          <FileText className="w-5 h-5" />
                          {file.name} ({formatBytes(file.size)})
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="pt-2">
                    <Button
                      type="button"
                      onClick={handleLiveUpload}
                      loading={isLoading}
                      disabled={!file}
                      className="w-full md:w-auto"
                    >
                      <Upload className="w-4 h-4 mr-1" />
                      Start Live Processing
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="bg-primary-light border border-primary/20 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <p className="font-medium text-primary-dark flex items-center gap-2">
                          <FileText className="w-5 h-5" />
                          {liveJob?.filename || liveProgress?.filename}
                        </p>
                        <p className="text-sm text-primary-dark/70 mt-1">
                          Job ID: {liveJob?.id || liveProgress?.id} • {liveJob?.total_rows || liveProgress?.total_rows} rows
                        </p>
                      </div>
                      <span className={cn(
                        'px-3 py-1 rounded-full text-xs font-medium',
                        liveProgress?.status === 'processing' && 'bg-yellow-100 text-yellow-800',
                        liveProgress?.status === 'completed' && 'bg-green-100 text-green-800',
                        liveProgress?.status === 'failed' && 'bg-red-100 text-red-800',
                        liveProgress?.status === 'cancelled' && 'bg-gray-100 text-gray-800',
                        liveProgress?.status === 'pending' && 'bg-blue-100 text-blue-800'
                      )}>
                        {liveProgress?.status ? liveProgress.status.charAt(0).toUpperCase() + liveProgress.status.slice(1) : 'Starting'}
                        {liveProgress?.status === 'processing' && <Loader2 className="w-3 h-3 ml-1 animate-spin inline" />}
                      </span>
                    </div>

                    {liveProgress && (
                      <div className="space-y-3 relative">
                        {/* Live Animation Overlay */}
                        {liveProgress.status === 'processing' && (
                          <LiveUploadAnimation progress={liveProgress} />
                        )}

                        <div>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-text-muted">Progress</span>
                            <span className="font-medium text-text">{liveProgress.progress_percent}%</span>
                          </div>
                          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div
                              className={cn('h-full rounded-full transition-all duration-300',
                                liveProgress.status === 'completed' ? 'bg-green-500' :
                                liveProgress.status === 'failed' ? 'bg-red-500' :
                                'bg-primary'
                              )}
                              style={{ width: `${liveProgress.progress_percent}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                          <div className="p-3 bg-white/50 rounded-lg">
                            <p className="text-text-muted">Processed</p>
                            <p className="font-bold text-text">{liveProgress.processed}/{liveProgress.total_rows}</p>
                          </div>
                          <div className="p-3 bg-white/50 rounded-lg">
                            <p className="text-text-muted">Created</p>
                            <p className="font-bold text-green-600">{liveProgress.created}</p>
                          </div>
                          <div className="p-3 bg-white/50 rounded-lg">
                            <p className="text-text-muted">Merged</p>
                            <p className="font-bold text-blue-600">{liveProgress.merged}</p>
                          </div>
                          <div className="p-3 bg-white/50 rounded-lg">
                            <p className="text-text-muted">Duplicates</p>
                            <p className="font-bold text-amber-600">{liveProgress.duplicates}</p>
                          </div>
                          <div className="p-3 bg-white/50 rounded-lg md:col-span-2">
                            <p className="text-text-muted">Elapsed Time</p>
                            <p className="font-bold text-text">{formatDuration(liveProgress.started_at, liveProgress.completed_at)}</p>
                          </div>
                          {liveProgress.errors?.length > 0 && (
                            <div className="p-3 bg-white/50 rounded-lg md:col-span-2 border border-red-200">
                              <p className="text-text-muted">Errors</p>
                              <p className="font-bold text-red-600">{liveProgress.errors.length}</p>
                            </div>
                          )}
                        </div>

                        {liveProgress.errors?.length > 0 && (
                          <details className="group">
                            <summary className="cursor-pointer text-sm text-red-600 hover:underline flex items-center gap-1">
                              <AlertCircle className="w-4 h-4" />
                              View Errors ({liveProgress.errors.length})
                            </summary>
                            <ul className="mt-2 max-h-40 overflow-y-auto list-disc pl-5 text-sm text-red-600 space-y-1">
                              {liveProgress.errors.slice(0, 10).map((err, i) => (
                                <li key={i}>{err}</li>
                              ))}
                              {liveProgress.errors.length > 10 && (
                                <li className="text-text-muted">... and {liveProgress.errors.length - 10} more</li>
                              )}
                            </ul>
                          </details>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    {liveProgress?.status === 'processing' && (
                      <Button variant="outline" onClick={cancelLiveJob} className="flex-1">
                        <Pause className="w-4 h-4 mr-1" />
                        Cancel Job
                      </Button>
                    )}
                    {liveProgress && (liveProgress.status === 'completed' || liveProgress.status === 'failed' || liveProgress.status === 'cancelled') && (
                      <Button variant="outline" onClick={() => { setLiveJob(null); setLiveProgress(null); setFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }} className="flex-1">
                        <Trash2 className="w-4 h-4 mr-1" />
                        Clear & Upload Another
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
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