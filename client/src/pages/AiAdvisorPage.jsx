import React, { useState } from 'react';
import { BrainCircuit, Send } from 'lucide-react';
import { api } from '../api/client.js';
import { useFetch } from '../hooks/useFetch.js';
import { useToast } from '../context/ToastContext.jsx';
import AdvisoryBanner from '../components/AdvisoryBanner.jsx';
import { Badge, Card, ErrorState, Field, Loading, PageHeader } from '../components/UI.jsx';

const SUGGESTED_QUESTIONS = [
  'What caused the waiting time difference between Fixed and Smart?',
  'What is the unmet demand and top blocking reason?',
  'Which resources had the highest utilisation?',
];

export default function AiAdvisorPage() {
  const { error } = useToast();
  const [simulationId, setSimulationId] = useState('');
  const [question, setQuestion] = useState('');
  const [explanation, setExplanation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);

  const { data, loading, error: fetchError, reload } = useFetch(() => Promise.all([api.aiStatus(), api.simulations({ limit: 50 })]), []);
  const [status, history] = data ?? [null, { items: [] }];

  const explain = async () => {
    if (!simulationId) return;
    setBusy(true);
    try {
      setExplanation(await api.explainSimulation(simulationId));
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const ask = async (text) => {
    if (!simulationId || !text.trim()) return;
    setBusy(true);
    try {
      const result = await api.queryAi({ simulationId, question: text.trim() });
      setMessages((prev) => [...prev, { question: text.trim(), ...result }]);
      setQuestion('');
    } catch (err) {
      error(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading label="Loading AI advisor…" />;
  if (fetchError) return <ErrorState message={fetchError} onRetry={reload} />;

  return (
    <>
      <PageHeader title="AI Simulation Advisor" subtitle="Server-side Gemini explanations of deterministic metrics with guaranteed fallback" />
      <AdvisoryBanner text="Gemini may explain simulation results only. It never diagnoses, assigns priority, allocates patients, reserves resources, or overrides deterministic output." />

      <Card title="Advisor Status" subtitle="The application works fully when Gemini is unavailable">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Badge color={status?.available ? 'teal' : 'amber'}>{status?.mode === 'gemini' ? 'Gemini enabled' : 'Deterministic fallback active'}</Badge>
          <span className="text-slate-600">Model: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{status?.model}</code></span>
          <span className="text-slate-500">API key configured: {status?.configured ? 'yes' : 'no'}</span>
        </div>
      </Card>

      <Card title="Select Simulation" subtitle="All explanations are grounded in the chosen advisory simulation snapshot">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1">
            <Field label="Simulation">
              <select className="input" value={simulationId} onChange={(e) => { setSimulationId(e.target.value); setExplanation(null); setMessages([]); }}>
                <option value="">Choose a simulation…</option>
                {(history.items ?? []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </Field>
          </div>
          <button type="button" onClick={explain} disabled={!simulationId || busy} className="btn-primary">
            <BrainCircuit className="h-4 w-4" /> {busy ? 'Working…' : 'Explain Results'}
          </button>
        </div>

        {explanation && (
          <div className="mt-5 space-y-3 rounded-lg border border-teal-200 bg-teal-50/50 p-4 text-sm">
            <div className="flex items-center gap-2">
              <Badge color={explanation.source === 'gemini' ? 'teal' : 'amber'}>{explanation.source === 'gemini' ? 'Gemini' : 'Rule-based fallback'}</Badge>
              <Badge color="slate">Advisory</Badge>
            </div>
            <p className="text-navy-800">{explanation.summary}</p>
            <div>
              <p className="label">Bottlenecks</p>
              <ul className="list-disc pl-5 text-xs text-slate-700">{(explanation.bottlenecks ?? []).map((item, i) => <li key={i}>{item}</li>)}</ul>
            </div>
            <div>
              <p className="label">Capacity suggestions (not clinical guidance)</p>
              <ul className="list-disc pl-5 text-xs text-slate-700">{(explanation.recommendations ?? []).map((item, i) => <li key={i}>{item}</li>)}</ul>
            </div>
            <p className="text-xs text-slate-600">{explanation.unmetDemandExplanation}</p>
          </div>
        )}
      </Card>

      <Card title="Ask About Simulation Metrics" subtitle="Questions are answered strictly from the selected simulation JSON">
        <div className="mb-3 flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button key={q} type="button" disabled={!simulationId || busy} onClick={() => ask(q)} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 hover:border-teal-400 disabled:opacity-40">
              {q}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="flex gap-2">
          <input className="input flex-1" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about waiting time, utilisation, unmet demand…" disabled={!simulationId} />
          <button type="submit" disabled={!simulationId || busy || question.trim().length < 3} className="btn-accent"><Send className="h-4 w-4" /> Ask</button>
        </form>

        {messages.length > 0 && (
          <div className="mt-5 space-y-3" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                <p className="font-semibold text-navy-800">{m.question}</p>
                <p className="mt-1 text-slate-700">{m.answer}</p>
                <Badge color={m.source === 'gemini' ? 'teal' : 'slate'}>{m.source === 'gemini' ? 'Gemini' : 'Deterministic fallback'}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
