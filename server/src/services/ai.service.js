import { z } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ADVISORY_DISCLAIMER } from '../engine/constants.js';
import { resolveSimulation } from './simulation.service.js';

const SYSTEM_GUARDRAILS = [
  'You are the MediBalance advisory simulation analyst.',
  'MediBalance uses PREDEFINED FICTIONAL patient priority categories and SYNTHETIC cases.',
  'You may ONLY explain deterministic simulation metrics, waiting times, resource utilisation, unmet demand, bottlenecks, and capacity suggestions.',
  'Never diagnose patients, never interpret symptoms, never assign clinical priority, never instruct the system to allocate patients or reserve resources, and never claim medical validity.',
  'Keep all output concise, factual, and explicitly advisory.',
  'Return ONLY valid JSON matching the requested schema.',
].join(' ');

const explanationSchema = z.object({
  summary: z.string().max(1200),
  bottlenecks: z.array(z.string().max(300)).max(6),
  recommendations: z.array(z.string().max(300)).max(6),
  unmetDemandExplanation: z.string().max(800),
});

const queryAnswerSchema = z.object({
  answer: z.string().max(1200),
});

let consecutiveFailures = 0;
let cooldownUntil = 0;
const COOLDOWN_MS = 60_000;

function aiAvailable() {
  return Boolean(env.geminiApiKey) && Date.now() >= cooldownUntil;
}

export function getAiStatus() {
  return {
    configured: Boolean(env.geminiApiKey),
    available: aiAvailable(),
    model: env.geminiModel,
    mode: aiAvailable() ? 'gemini' : 'fallback',
    cooldownActive: Date.now() < cooldownUntil,
    advisory: true,
    disclaimer: ADVISORY_DISCLAIMER,
  };
}

function compactSimulation(simulation) {
  return {
    name: simulation.name,
    scenarioKey: simulation.scenarioKey,
    horizonMinutes: simulation.horizonMinutes,
    comparison: simulation.comparison,
    fixed: {
      summary: simulation.results?.fixed?.summary,
      utilization: simulation.results?.fixed?.utilization,
      unmetDemand: simulation.results?.fixed?.unmetDemand,
      reasonCodes: simulation.results?.fixed?.reasonCodes,
    },
    smart: {
      summary: simulation.results?.smart?.summary,
      utilization: simulation.results?.smart?.utilization,
      unmetDemand: simulation.results?.smart?.unmetDemand,
      reasonCodes: simulation.results?.smart?.reasonCodes,
    },
    alerts: simulation.alerts,
  };
}

function stripCodeFences(text) {
  return String(text ?? '')
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
}

async function callGemini(prompt, schema) {
  if (!aiAvailable()) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`;
  try {
    const response = await fetch(`${url}?key=${encodeURIComponent(env.geminiApiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_GUARDRAILS }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 1024 },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`HTTP_${response.status}`);
    const payload = await response.json();
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('EMPTY_RESPONSE');
    const parsed = JSON.parse(stripCodeFences(text));
    const validated = schema.safeParse(parsed);
    if (!validated.success) throw new Error('SCHEMA_MISMATCH');
    consecutiveFailures = 0;
    return validated.data;
  } catch (error) {
    consecutiveFailures += 1;
    if (consecutiveFailures >= 3) cooldownUntil = Date.now() + COOLDOWN_MS;
    logger.warn('Gemini advisory unavailable; using deterministic fallback', {
      reason: error.name,
      status: error.message?.startsWith('HTTP_') ? error.message.slice(0, 12) : undefined,
    });
    return null;
  }
}

function buildFallbackExplanation(simulation) {
  const { comparison, results, alerts } = simulation;
  const bottlenecks = (alerts ?? [])
    .slice(0, 4)
    .map((a) => `${a.strategy.toUpperCase()}: ${a.message}`);
  if (bottlenecks.length === 0) {
    bottlenecks.push('No simulated capacity threshold was exceeded under this scenario.');
  }
  const recommendations = [];
  if ((results.smart.utilization.beds.icu ?? 0) >= 80) {
    recommendations.push('Evaluate ICU bed headroom or elective throughput before comparable surges.');
  }
  if ((results.smart.utilization.staff.overall ?? 0) >= 80) {
    recommendations.push('Review doctor and nurse capacity slots and specialty coverage.');
  }
  if ((results.smart.utilization.equipment.overall ?? 0) >= 80) {
    recommendations.push('Review ventilator, monitor and infusion pump availability by care level.');
  }
  if (comparison.unmetDemandCount.delta < 0) {
    recommendations.push('Smart reduced synthetic unmet demand relative to Fixed FIFO under this snapshot.');
  }
  if (recommendations.length === 0) {
    recommendations.push('Current simulated capacity absorbed the synthetic surge without major strain.');
  }
  const unmet = results.smart.unmetDemand;
  const unmetDemandExplanation =
    unmet.count === 0
      ? 'All synthetic cases in this scenario were allocated within the simulated horizon.'
      : `${unmet.count} synthetic cases (${unmet.rate}%) were unmet under Smart. Top blocking reasons: ` +
        Object.entries(unmet.byReasonCode)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([code, count]) => `${code} (${count})`)
          .join(', ') +
        '.';

  return {
    source: 'fallback',
    summary:
      `Advisory comparison: Smart average wait ${comparison.avgWaitMinutes.smart} min vs Fixed ` +
      `${comparison.avgWaitMinutes.fixed} min (${comparison.avgWaitMinutes.improvementPct}% change); ` +
      `unmet demand ${comparison.unmetDemandPct.smart}% vs ${comparison.unmetDemandPct.fixed}%. ` +
      comparison.advisorySummary,
    bottlenecks,
    recommendations,
    unmetDemandExplanation,
    advisory: true,
    disclaimer: ADVISORY_DISCLAIMER,
  };
}

export async function explainSimulation(simulationOrId, { forceFresh = false } = {}) {
  const simulation =
    typeof simulationOrId === 'string' || simulationOrId?._id
      ? await resolveSimulation(simulationOrId?._id ?? simulationOrId)
      : simulationOrId;
  if (!forceFresh && simulation.aiExplanation?.source === 'gemini') {
    return simulation.aiExplanation;
  }

  const compact = compactSimulation(simulation);
  const prompt =
    'Explain the following advisory synthetic surge simulation results for Fixed vs Smart allocation. ' +
    'Return JSON with keys: summary (string), bottlenecks (array of strings), ' +
    'recommendations (array of strings), unmetDemandExplanation (string). ' +
    'Do not provide medical advice or clinical triage guidance.\n' +
    JSON.stringify(compact);

  const ai = await callGemini(prompt, explanationSchema);
  if (ai) {
    const explanation = {
      ...ai,
      source: 'gemini',
      advisory: true,
      disclaimer: ADVISORY_DISCLAIMER,
    };
    try {
      const { Simulation } = await import('../models/Simulation.js');
      await Simulation.findByIdAndUpdate(simulation._id, { $set: { aiExplanation: explanation } });
    } catch {
      // Caching is optional.
    }
    return explanation;
  }
  return buildFallbackExplanation(simulation);
}

function buildFallbackAnswer(simulation, question) {
  const q = question.toLowerCase();
  const { comparison, results } = simulation;
  let answer;
  if (/wait|delay|time/.test(q)) {
    answer = `Average waiting time was ${comparison.avgWaitMinutes.fixed} min under Fixed and ${comparison.avgWaitMinutes.smart} min under Smart (${comparison.avgWaitMinutes.delta} min difference). Median waits were ${comparison.medianWaitMinutes.fixed} and ${comparison.medianWaitMinutes.smart} min respectively.`;
  } else if (/unmet|shortage|blocked|demand/.test(q)) {
    answer = `Unmet demand was ${results.fixed.unmetDemand.count} (${results.fixed.unmetDemand.rate}%) for Fixed and ${results.smart.unmetDemand.count} (${results.smart.unmetDemand.rate}%) for Smart. Leading Smart blocking reasons: ${Object.entries(results.smart.unmetDemand.byReasonCode).slice(0, 3).map(([k, v]) => `${k}: ${v}`).join(', ') || 'none'}.`;
  } else if (/util|occup|bed|icu|staff|nurse|doctor|equip|ventilator|monitor/.test(q)) {
    const u = results.smart.utilization;
    answer = `Smart utilisation: beds ${u.beds.overall}% (ICU ${u.beds.icu}%, general ${u.beds.general}%), staff ${u.staff.overall}% (doctors ${u.staff.doctor}%, nurses ${u.staff.nurse}%), equipment ${u.equipment.overall}%.`;
  } else if (/fixed|smart|compare|comparison/.test(q)) {
    answer = comparison.advisorySummary;
  } else {
    answer =
      `${comparison.advisorySummary} Current bottlenecks: ` +
      (simulation.alerts ?? []).slice(0, 3).map((a) => a.message).join(' ') +
      ' Ask about waiting time, utilisation, unmet demand, or Fixed vs Smart.';
  }
  return { answer, source: 'fallback', advisory: true, disclaimer: ADVISORY_DISCLAIMER };
}

export async function querySimulation({ simulationId, question }) {
  const simulation = await resolveSimulation(simulationId);
  const prompt =
    'Answer this question about the advisory synthetic simulation JSON below using only its metrics. ' +
    'Return JSON with a single key "answer" (string). Do not diagnose, assign clinical priority, or recommend clinical actions.\n' +
    `Question: ${question}\n` +
    JSON.stringify(compactSimulation(simulation));

  const ai = await callGemini(prompt, queryAnswerSchema);
  if (ai) {
    return { ...ai, source: 'gemini', advisory: true, disclaimer: ADVISORY_DISCLAIMER };
  }
  return buildFallbackAnswer(simulation, question);
}
