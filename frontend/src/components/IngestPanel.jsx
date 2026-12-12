import { useEffect, useRef, useState } from 'react'
import { extractErrorMessage, ingestEmail, uploadEmailsFile } from '../api'
import { CloseIcon, UploadIcon } from './Icons'

export default function IngestPanel({ isOpen, onClose, onIngested, onOpenTicket }) {
  const [tab, setTab] = useState('paste') // 'paste' | 'upload'
  const [pasteMode, setPasteMode] = useState('raw') // 'raw' | 'fields'

  const [rawText, setRawText] = useState('')
  const [senderName, setSenderName] = useState('')
  const [senderEmail, setSenderEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [receivedAt, setReceivedAt] = useState('')

  const [selectedFile, setSelectedFile] = useState(null)
  const fileInputRef = useRef(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [singleResult, setSingleResult] = useState(null)
  const [bulkResult, setBulkResult] = useState(null)

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleSingleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSingleResult(null)
    setBulkResult(null)

    let payload = {}
    if (pasteMode === 'raw') {
      if (!rawText.trim()) {
        setError('Please paste an email before submitting.')
        return
      }
      payload = { raw_text: rawText.trim() }
    } else {
      if (!senderEmail.trim() || !subject.trim() || !body.trim()) {
        setError('Sender email, subject, and body are required.')
        return
      }
      let isoTimestamp
      if (receivedAt) {
        const parsedDate = new Date(receivedAt)
        if (Number.isNaN(parsedDate.getTime())) {
          setError('Please enter a valid timestamp.')
          return
        }
        isoTimestamp = parsedDate.toISOString()
      }
      payload = {
        sender_name: senderName.trim() || undefined,
        sender_email: senderEmail.trim(),
        subject: subject.trim(),
        body: body.trim(),
        received_at: isoTimestamp,
      }
    }

    setSubmitting(true)
    try {
      const res = await ingestEmail(payload)
      setSingleResult(res)
      onIngested?.()
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to ingest email'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleBulkUpload = async (e) => {
    e.preventDefault()
    setError('')
    setSingleResult(null)
    setBulkResult(null)

    if (!selectedFile) {
      setError('Please select a CSV or JSON file.')
      return
    }

    setSubmitting(true)
    try {
      const res = await uploadEmailsFile(selectedFile)
      setBulkResult(res)
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      onIngested?.()
    } catch (err) {
      setError(extractErrorMessage(err, 'Bulk upload failed'))
    } finally {
      setSubmitting(false)
    }
  }

  const renderOutcomeBanner = () => {
    if (!singleResult) return null
    const { outcome, ticket_id: ticketId, reason } = singleResult

    let styles = 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
    let headline = `Created new ticket #${ticketId}`
    if (outcome === 'merged') {
      styles = 'border-cyan-400/80 bg-cyan-500/20 text-cyan-100'
      headline = `Merged into ticket #${ticketId}`
    } else if (outcome === 'duplicate') {
      styles = 'border-amber-400/80 bg-amber-500/20 text-amber-100'
      headline = `Blocked as duplicate (ticket #${ticketId})`
    }

    return (
      <div className={`mt-4 rounded-xl border p-3.5 ${styles}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold">
              {headline}
              {reason ? `: ${reason}` : ''}
            </p>
            <p className="mt-0.5 text-xs opacity-90">
              Outcome: <span className="font-mono font-bold uppercase">{outcome}</span> · Ticket ID:{' '}
              <span className="font-mono font-bold">#{ticketId}</span>
            </p>
          </div>
          {ticketId != null && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenTicket?.(ticketId)
              }}
              className="rounded-lg border border-white/30 bg-slate-950/60 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-950"
            >
              Open Ticket #{ticketId}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-white">Ingest Customer Emails</h2>
            <p className="text-xs text-slate-300">
              Paste a single email or upload a CSV / JSON batch for instant triage &amp; deduplication.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close ingest modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-4 border-b border-slate-800 px-6 pt-3">
          <button
            type="button"
            onClick={() => {
              setTab('paste')
              setError('')
              setBulkResult(null)
            }}
            className={`border-b-2 pb-2.5 text-sm font-bold transition ${
              tab === 'paste'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Paste Email
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('upload')
              setError('')
              setSingleResult(null)
            }}
            className={`border-b-2 pb-2.5 text-sm font-bold transition ${
              tab === 'upload'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Bulk CSV / JSON Upload
          </button>
        </div>

        <div className="p-6">
          {tab === 'paste' ? (
            <form onSubmit={handleSingleSubmit} className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPasteMode('raw')
                      setError('')
                    }}
                    className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                      pasteMode === 'raw'
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Raw Email Text
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPasteMode('fields')
                      setError('')
                    }}
                    className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                      pasteMode === 'fields'
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Structured Fields
                  </button>
                </div>
              </div>

              {pasteMode === 'raw' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-200">
                    Raw Email Content
                  </label>
                  <textarea
                    rows={7}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder={`From: Asha <asha@example.com>\nSubject: Still waiting on ORD-4521\n\nI was charged twice for order ORD-4521. Any update on my refund?`}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Sender Name
                    </label>
                    <input
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Asha"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Sender Email *
                    </label>
                    <input
                      type="email"
                      value={senderEmail}
                      onChange={(e) => setSenderEmail(e.target.value)}
                      placeholder="asha@example.com"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Subject *
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Charged twice for ORD-4521"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Received At (optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={receivedAt}
                      onChange={(e) => setReceivedAt(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-200">
                      Email Body *
                    </label>
                    <textarea
                      rows={4}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder="I was charged twice for ORD-4521. Please refund immediately."
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-cyan-300 disabled:opacity-50"
                >
                  {submitting ? 'Triaging...' : 'Ingest & Triage Email'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleBulkUpload} className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/70 p-8 text-center transition hover:border-cyan-400">
                <UploadIcon className="mb-2 h-8 w-8 text-cyan-400" />
                <span className="text-sm font-bold text-white">
                  {selectedFile ? selectedFile.name : 'Choose a .csv or .json file'}
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  Columns: sender_name, sender_email, subject, body, received_at
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
                >
                  {submitting ? 'Uploading...' : 'Upload & Process Batch'}
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/70 bg-rose-500/15 p-3 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          {renderOutcomeBanner()}

          {bulkResult && (
            <div className="mt-4 rounded-xl border border-emerald-500/60 bg-emerald-500/15 p-3.5 text-xs text-emerald-100">
              <p className="text-sm font-bold">
                Processed {bulkResult.processed} emails · {bulkResult.created} created ·{' '}
                {bulkResult.merged} merged · {bulkResult.duplicates} duplicates blocked
              </p>
              {Array.isArray(bulkResult.errors) && bulkResult.errors.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-4 text-rose-200">
                  {bulkResult.errors.map((errMsg, i) => (
                    <li key={i}>{errMsg}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
