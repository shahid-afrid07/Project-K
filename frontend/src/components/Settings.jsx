import { useEffect, useState } from 'react';
import { Check, Download, RotateCcw, Settings as SettingsIcon, Wifi } from 'lucide-react';
import api from '../api';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Modal } from './ui/Modal';

const SLA_FIELDS = [
  { key: 'critical_bug_hours', label: 'Critical bug response time', suffix: 'hours' },
  { key: 'bug_hours', label: 'Bug response time', suffix: 'hours' },
  { key: 'refund_hours', label: 'Refund response time', suffix: 'hours' },
  { key: 'inquiry_hours', label: 'Inquiry response time', suffix: 'hours' },
  { key: 'warning_percent', label: 'SLA warning threshold', suffix: '%' },
  { key: 'senior_review_amount', label: 'Senior review refund threshold', suffix: '$' },
];

const CATEGORIES = ['bug', 'refund', 'inquiry', 'spam'];
const TEAMS = ['tech', 'finance', 'support', 'senior_review', 'none'];

function Section({ title, description, children }) {
  return (
    <Card>
      <div className="mb-5">
        <h3 className="text-lg font-semibold capitalize text-text">{title}</h3>
        <p className="mt-1 text-sm text-text-muted">{description}</p>
      </div>
      {children}
    </Card>
  );
}

function Toggle({ label, description, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 border-b border-border py-3 last:border-0">
      <span>
        <span className="block text-sm font-medium text-text">{label}</span>
        <span className="mt-1 block text-xs text-text-muted">{description}</span>
      </span>
      <input type="checkbox" className="mt-1 h-4 w-4 accent-primary" checked={checked} onChange={onChange} />
    </label>
  );
}

export function SettingsPage() {
  const [sla, setSla] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingSla, setSavingSla] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [health, setHealth] = useState(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [keywordText, setKeywordText] = useState('');
  const [keywordTeam, setKeywordTeam] = useState('senior_review');
  const [criticalRule, setCriticalRule] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const refreshHealth = async () => {
    setCheckingHealth(true);
    try {
      const { data } = await api.health();
      setHealth(data);
      setError('');
    } catch {
      setHealth({ api: 'offline', ollama: false, qwen_model: 'qwen2.5:3b', qwen_available: false });
      setError('Could not connect to the API. Check that the backend is running.');
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getSla(), api.getSettings()])
      .then(([slaResponse, settingsResponse]) => {
        if (!cancelled) {
          setSla(slaResponse.data);
          setSettings(settingsResponse.data);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not load settings. Check that the backend is running.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    // Health check runs in its own effect to avoid sync setState in effect
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    // Use async IIFE to avoid sync setState in effect warning
    (async () => {
      await refreshHealth();
    })();
    const refreshAfterReconnect = (event) => {
      if (event.detail?.view === 'settings') refreshHealth();
    };
    window.addEventListener('projectk:reconnected', refreshAfterReconnect);
    return () => window.removeEventListener('projectk:reconnected', refreshAfterReconnect);
  }, []);

  const updateSettingsValue = (key, value) => {
    setSettings((current) => ({ ...current, [key]: value }));
    setMessage('');
  };

  const saveSla = async (event) => {
    event.preventDefault();
    setSavingSla(true);
    setMessage('');
    setError('');
    try {
      const payload = Object.fromEntries(SLA_FIELDS.map(({ key }) => [key, Number(sla[key])]));
      const { data } = await api.updateSla(payload);
      setSla(data);
      setMessage('SLA settings saved. Open tickets were re-routed and their deadlines recalculated.');
    } catch (saveError) {
      setError(saveError.response?.data?.detail || 'Could not save SLA settings. Check the values and try again.');
    } finally { setSavingSla(false); }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    setMessage('');
    setError('');
    try {
      const { data } = await api.updateSettings(settings);
      setSettings(data);
      setMessage('Settings saved. Open tickets were re-routed and deadlines recalculated.');
    } catch (saveError) {
      setError(saveError.response?.data?.detail || 'Could not save settings. Check the values and try again.');
    } finally { setSavingSettings(false); }
  };

  const addKeywordRule = () => {
    const keywords = keywordText.split(',').map((word) => word.trim()).filter(Boolean);
    if (!keywords.length) return;
    updateSettingsValue('keyword_rules', [
      ...settings.keyword_rules,
      { keywords, team: keywordTeam, urgency: criticalRule ? 'critical' : null },
    ]);
    setKeywordText('');
    setCriticalRule(false);
  };

  const exportTickets = async (format) => {
    try {
      const response = await api.exportTickets(format);
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `triaged-tickets.${format}`;
      link.click();
      URL.revokeObjectURL(url);
      setMessage(`Ticket export downloaded as ${format.toUpperCase()}.`);
      setError('');
    } catch {
      setError('Could not export tickets. Check the backend connection and try again.');
    }
  };

  const confirmReset = async () => {
    setResetting(true);
    setError('');
    try {
      const { data } = await api.resetInbox();
      setResetOpen(false);
      setMessage(`Inbox reset. Removed ${data.deleted_tickets} tickets and ${data.deleted_emails} emails; settings were kept.`);
    } catch {
      setError('Could not reset the inbox. Check the backend connection and try again.');
    } finally { setResetting(false); }
  };

  if (loading) return <section className="p-6 text-sm text-text-muted" role="status">Loading settings…</section>;
  if (!sla || !settings) return <section className="p-6 text-sm text-danger" role="alert">{error || 'Settings are unavailable.'}</section>;

  return (
    <section className="h-full overflow-y-auto bg-bg px-6 py-6">
      <div className="mx-auto max-w-4xl space-y-6 pb-8">
        <header>
          <div className="mb-2 flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2 text-primary"><SettingsIcon className="h-5 w-5" /></div>
            <h2 className="text-xl font-semibold text-text">Settings</h2>
          </div>
          <p className="text-sm text-text-muted">Configure response deadlines, ticket routing, board behavior, and demo tools.</p>
        </header>

        {error && <p role="alert" className="rounded-md bg-danger-light p-3 text-sm text-danger">{error}</p>}
        {message && <p role="status" className="rounded-md bg-success-light p-3 text-sm text-success">{message}</p>}

        <Section title="SLA & Escalation" description="Set response deadlines, senior refund review, and the warning point. Saving updates open tickets.">
          <form onSubmit={saveSla} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {SLA_FIELDS.map(({ key, label, suffix }) => (
                <label key={key} className="space-y-1">
                  <span className="text-sm font-medium text-text">{label}</span>
                  <span className="flex items-center rounded-md border border-border bg-white px-3 focus-within:ring-2 focus-within:ring-primary/20">
                    <input
                      aria-label={label}
                      className="w-full py-2 text-text outline-none"
                      type="number"
                      min={key === 'warning_percent' ? '0.1' : '0.01'}
                      max={key === 'warning_percent' ? '99.9' : undefined}
                      step="0.1"
                      required
                      value={sla[key] ?? ''}
                      onChange={(event) => setSla((current) => ({ ...current, [key]: event.target.value }))}
                    />
                    <span className="text-xs text-text-muted">{suffix}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="flex justify-end border-t border-border pt-4">
              <Button type="submit" loading={savingSla}><Check className="h-4 w-4" />Save &amp; Recalculate Open Tickets</Button>
            </div>
          </form>
        </Section>

        <Section title="Smart Routing & Escalation Rules" description="Choose a default team for each category and add whole-word email keywords that override routing.">
          <div className="grid gap-3 sm:grid-cols-2">
            {CATEGORIES.map((category) => (
              <label key={category} className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
                <span className="text-sm font-medium capitalize text-text">{category}</span>
                <select
                  aria-label={`${category} default team`}
                  value={settings.category_routes[category]}
                  onChange={(event) => updateSettingsValue('category_routes', { ...settings.category_routes, [category]: event.target.value })}
                  className="rounded-md border border-border bg-white px-3 py-2 text-sm capitalize text-text"
                >{TEAMS.map((team) => <option key={team} value={team}>{team.replace('_', ' ')}</option>)}</select>
              </label>
            ))}
          </div>
          <div className="mt-5 rounded-lg border border-border p-4">
            <h4 className="text-sm font-semibold text-text">Custom keyword rules</h4>
            <p className="mt-1 text-xs text-text-muted">Separate multiple words with commas. A match is case-insensitive and uses whole words.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_12rem_auto]">
              <input aria-label="Rule keywords" value={keywordText} onChange={(event) => setKeywordText(event.target.value)} placeholder="chargeback, lawyer, outage" className="rounded-md border border-border px-3 py-2 text-sm" />
              <select aria-label="Keyword rule team" value={keywordTeam} onChange={(event) => setKeywordTeam(event.target.value)} className="rounded-md border border-border bg-white px-3 py-2 text-sm capitalize">{TEAMS.map((team) => <option key={team} value={team}>{team.replace('_', ' ')}</option>)}</select>
              <Button type="button" variant="outline" onClick={addKeywordRule}>Add rule</Button>
            </div>
            <Toggle label="Raise matching tickets to critical" description="Apply critical urgency when any keyword in this rule matches." checked={criticalRule} onChange={(event) => setCriticalRule(event.target.checked)} />
            {settings.keyword_rules.length > 0 && <ul className="mt-3 space-y-2">{settings.keyword_rules.map((rule, index) => (
              <li key={`${rule.keywords.join('-')}-${index}`} className="flex items-center justify-between gap-3 rounded-md bg-bg px-3 py-2 text-sm">
                <span><strong>{rule.keywords.join(', ')}</strong> → {rule.team.replace('_', ' ')}{rule.urgency === 'critical' ? ' · Critical' : ''}</span>
                <button type="button" className="text-danger hover:underline" onClick={() => updateSettingsValue('keyword_rules', settings.keyword_rules.filter((_, i) => i !== index))}>Remove</button>
              </li>
            ))}</ul>}
          </div>
          <div className="mt-4 flex justify-end border-t border-border pt-4"><Button type="button" loading={savingSettings} onClick={saveSettings}>Save Routing Rules</Button></div>
        </Section>

        <Section title="Threading, Duplicate & Board Preferences" description="Tune email matching and choose which tickets appear on the Action Board.">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1"><span className="text-sm font-medium text-text">Subject similarity threshold</span><input aria-label="Subject similarity threshold" className="w-full rounded-md border border-border bg-white px-3 py-2" type="number" min="0" max="100" step="1" value={settings.subject_similarity_threshold} onChange={(event) => updateSettingsValue('subject_similarity_threshold', Number(event.target.value))} /></label>
            <label className="space-y-1"><span className="text-sm font-medium text-text">Body similarity threshold</span><input aria-label="Body similarity threshold" className="w-full rounded-md border border-border bg-white px-3 py-2" type="number" min="0" max="100" step="1" value={settings.body_similarity_threshold} onChange={(event) => updateSettingsValue('body_similarity_threshold', Number(event.target.value))} /></label>
          </div>
          <div className="mt-3">
            <Toggle label="Reopen resolved tickets on follow-up" description="When enabled, matching follow-up email reopens its resolved ticket." checked={settings.reopen_resolved_on_followup} onChange={(event) => updateSettingsValue('reopen_resolved_on_followup', event.target.checked)} />
            <Toggle label="Hide spam from the Action Board" description="Spam remains included in Dashboard metrics." checked={settings.hide_spam_from_board} onChange={(event) => updateSettingsValue('hide_spam_from_board', event.target.checked)} />
          </div>
          <label className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4"><span><span className="block text-sm font-medium text-text">Auto-refresh tickets</span><span className="text-xs text-text-muted">Refresh board data and SLA states automatically.</span></span><select aria-label="Auto-refresh interval" className="rounded-md border border-border bg-white px-3 py-2 text-sm" value={settings.auto_refresh_seconds} onChange={(event) => updateSettingsValue('auto_refresh_seconds', Number(event.target.value))}><option value="0">Off</option><option value="15">15 seconds</option><option value="30">30 seconds</option></select></label>
          <div className="mt-4 flex justify-end border-t border-border pt-4"><Button type="button" loading={savingSettings} onClick={saveSettings}>Save Threading &amp; Board Preferences</Button></div>
        </Section>

        <Section title="AI Status & Demo Controls" description="Check local model availability and prepare a clean judge demo.">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border p-4">
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${health?.api === 'ok' ? 'bg-green-500' : 'bg-red-500'}`} />API: <strong>{health?.api === 'ok' ? 'Online' : 'Offline'}</strong></p>
              <p className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${health?.ollama ? 'bg-green-500' : 'bg-gray-400'}`} />Ollama: <strong>{health?.ollama ? 'Online' : 'Offline'}</strong></p>
              <p className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${health?.qwen_available ? 'bg-green-500' : 'bg-gray-400'}`} /><span>{health?.qwen_model || 'qwen2.5:3b'}:</span><strong>{health?.qwen_available ? 'Online' : 'Offline'}</strong></p>
            </div>
            <Button type="button" variant="outline" loading={checkingHealth} onClick={refreshHealth}><Wifi className="h-4 w-4" />Test Connection</Button>
          </div>
          <div className="mt-3"><Toggle label="Auto-generate reply drafts for new tickets" description="If the local models are off, the backend uses its built-in reply fallback." checked={settings.auto_generate_reply_drafts} onChange={(event) => updateSettingsValue('auto_generate_reply_drafts', event.target.checked)} /></div>
          <div className="mt-2 flex justify-end border-b border-border pb-4"><Button type="button" loading={savingSettings} onClick={saveSettings}>Save AI Preferences</Button></div>
          <div className="mt-4 flex flex-wrap justify-between gap-3">
            <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => exportTickets('csv')}><Download className="h-4 w-4" />Export CSV</Button><Button type="button" variant="outline" onClick={() => exportTickets('json')}><Download className="h-4 w-4" />Export JSON</Button></div>
            <Button type="button" variant="danger" onClick={() => setResetOpen(true)}><RotateCcw className="h-4 w-4" />Reset Inbox</Button>
          </div>
        </Section>
      </div>

      <Modal isOpen={resetOpen} onClose={() => !resetting && setResetOpen(false)} title="Reset inbox?" size="sm">
        <p className="text-sm text-text-muted">This permanently clears all tickets and emails from the inbox. Saved settings will remain.</p>
        <div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" disabled={resetting} onClick={() => setResetOpen(false)}>Cancel</Button><Button type="button" variant="danger" loading={resetting} onClick={confirmReset}>Reset Inbox</Button></div>
      </Modal>
    </section>
  );
}
