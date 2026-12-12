import { useEffect, useState } from 'react'
import { extractErrorMessage, getSlaConfig, updateSlaConfig } from '../api'
import { CloseIcon } from './Icons'

const DEFAULT_SLA = {
  critical_bug_hours: '4',
  bug_hours: '24',
  refund_hours: '24',
  inquiry_hours: '48',
  warning_percent: '25',
}

export default function SlaSettingsModal({ isOpen, onClose, onSaved }) {
  const [form, setForm] = useState(DEFAULT_SLA)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setError('')
    setLoading(true)
    getSlaConfig()
      .then((data) => {
        setForm({
          critical_bug_hours: String(data?.critical_bug_hours ?? 4),
          bug_hours: String(data?.bug_hours ?? 24),
          refund_hours: String(data?.refund_hours ?? 24),
          inquiry_hours: String(data?.inquiry_hours ?? 48),
          warning_percent: String(data?.warning_percent ?? 25),
        })
      })
      .catch((err) => setError(extractErrorMessage(err, 'Failed to load SLA settings')))
      .finally(() => setLoading(false))
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const numeric = {
      critical_bug_hours: Number(form.critical_bug_hours),
      bug_hours: Number(form.bug_hours),
      refund_hours: Number(form.refund_hours),
      inquiry_hours: Number(form.inquiry_hours),
      warning_percent: Number(form.warning_percent),
    }

    if (
      !(numeric.critical_bug_hours > 0) ||
      !(numeric.bug_hours > 0) ||
      !(numeric.refund_hours > 0) ||
      !(numeric.inquiry_hours > 0)
    ) {
      setError('All deadline hours must be greater than 0.')
      return
    }
    if (
      Number.isNaN(numeric.warning_percent) ||
      numeric.warning_percent < 0 ||
      numeric.warning_percent > 100
    ) {
      setError('Warning threshold percentage must be between 0 and 100.')
      return
    }

    setSaving(true)
    try {
      await updateSlaConfig(numeric)
      onSaved?.()
      onClose()
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update SLA settings'))
    } finally {
      setSaving(false)
    }
  }

  const fields = [
    { key: 'critical_bug_hours', label: 'Critical Bug Deadline (hours)', min: '0.1', max: undefined },
    { key: 'bug_hours', label: 'Standard Bug Deadline (hours)', min: '0.1', max: undefined },
    { key: 'refund_hours', label: 'Refund Request Deadline (hours)', min: '0.1', max: undefined },
    { key: 'inquiry_hours', label: 'General Inquiry Deadline (hours)', min: '0.1', max: undefined },
    {
      key: 'warning_percent',
      label: 'Near-Breach Escalation Threshold (% time left)',
      min: '0',
      max: '100',
    },
  ]

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-white">SLA Deadline Settings</h2>
            <p className="text-xs text-slate-300">
              Updating deadlines recalculates open tickets immediately.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close SLA settings"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {loading ? (
            <p className="text-sm text-slate-300">Loading current configuration...</p>
          ) : (
            fields.map((f) => (
              <div key={f.key}>
                <label className="mb-1 block text-xs font-semibold text-slate-200">{f.label}</label>
                <input
                  type="number"
                  step="any"
                  min={f.min}
                  max={f.max}
                  value={form[f.key]}
                  onChange={(e) => handleChange(f.key, e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm font-bold text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            ))
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/70 bg-rose-500/15 p-2.5 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || loading}
              className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
            >
              {saving ? 'Recalculating...' : 'Save & Recalculate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
