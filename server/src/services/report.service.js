import { Simulation } from '../models/Simulation.js';
import { ADVISORY_DISCLAIMER } from '../engine/constants.js';
import { ApiError } from '../utils/api-error.js';
import { resolveSimulation } from './simulation.service.js';

function escapeCsvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function toCsv(rows) {
  return rows
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
}

function buildSimulationCsv(simulation) {
  const rows = [
    ['MediBalance Advisory Simulation Report'],
    ['Disclaimer', ADVISORY_DISCLAIMER],
    ['Simulation', simulation.name],
    ['Scenario', simulation.scenarioKey],
    ['Seed', simulation.seed],
    ['Horizon (min)', simulation.horizonMinutes],
    ['Created', new Date(simulation.createdAt).toISOString()],
    [],
    ['Strategy', 'Patients', 'Allocated', 'Unmet', 'Unmet %', 'Avg Wait (min)', 'Median Wait', 'P90 Wait', 'Bed Util %', 'ICU Util %', 'Staff Util %', 'Equipment Util %'],
  ];
  for (const strategy of ['fixed', 'smart']) {
    const s = simulation.results[strategy].summary;
    const u = simulation.results[strategy].utilization;
    rows.push([
      strategy, s.totalPatients, s.allocatedCount, s.unallocatedCount, s.unmetDemandPct,
      s.avgWaitMinutes, s.medianWaitMinutes, s.p90WaitMinutes,
      u.beds.overall, u.beds.icu, u.staff.overall, u.equipment.overall,
    ]);
  }
  rows.push([]);
  rows.push(['Per-Patient Outcomes']);
  rows.push(['Strategy', 'MRN', 'Fictional Priority', 'Care Level', 'Arrival (min)', 'Allocated', 'Wait (min)', 'Reason Codes']);
  for (const strategy of ['fixed', 'smart']) {
    for (const o of simulation.results[strategy].outcomes) {
      rows.push([
        strategy, o.mrn, o.priority, o.requiredCareLevel, o.arrivalMinute,
        o.allocated ? 'yes' : 'no', o.waitMinutes, (o.reasonCodes ?? []).join(' | '),
      ]);
    }
  }
  return toCsv(rows);
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSimulationHtml(simulation) {
  const metricRow = (strategy) => {
    const s = simulation.results[strategy].summary;
    const u = simulation.results[strategy].utilization;
    return `<tr><td>${escapeHtml(strategy.toUpperCase())}</td><td>${s.totalPatients}</td><td>${s.allocatedCount}</td><td>${s.unallocatedCount} (${s.unmetDemandPct}%)</td><td>${s.avgWaitMinutes}</td><td>${u.beds.overall}% (ICU ${u.beds.icu}%)</td><td>${u.staff.overall}%</td><td>${u.equipment.overall}%</td></tr>`;
  };
  const alerts = (simulation.alerts ?? [])
    .map((a) => `<li><strong>${escapeHtml(a.severity.toUpperCase())}</strong> [${escapeHtml(a.strategy)}]: ${escapeHtml(a.message)}</li>`)
    .join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<title>MediBalance Report — ${escapeHtml(simulation.name)}</title>
<style>
body{font-family:Segoe UI,Arial,sans-serif;color:#0f2544;margin:40px;max-width:1080px}
h1{color:#0f2544} h2{margin-top:32px;color:#0d9488}
.banner{background:#fef3c7;border-left:4px solid #d97706;padding:12px 16px;border-radius:6px}
table{border-collapse:collapse;width:100%;margin-top:14px} th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:14px}
th{background:#0f2544;color:#fff} tr:nth-child(even){background:#f8fafc}
ul{padding-left:20px} .meta{color:#475569}
</style></head><body>
<h1>MediBalance — Advisory Simulation Report</h1>
<div class="banner"><strong>Advisory Notice:</strong> ${escapeHtml(ADVISORY_DISCLAIMER)} All cases are synthetic.</div>
<p class="meta"><strong>${escapeHtml(simulation.name)}</strong> · Scenario: ${escapeHtml(simulation.scenarioKey)} · Seed: ${simulation.seed} · Horizon: ${simulation.horizonMinutes} min · Generated: ${new Date(simulation.createdAt).toISOString()}</p>
<h2>Fixed vs Smart Summary</h2>
<table><thead><tr><th>Strategy</th><th>Patients</th><th>Allocated</th><th>Unmet</th><th>Avg Wait (min)</th><th>Bed Util</th><th>Staff Util</th><th>Equipment Util</th></tr></thead>
<tbody>${metricRow('fixed')}${metricRow('smart')}</tbody></table>
<h2>Advisory Interpretation</h2><p>${escapeHtml(simulation.comparison?.advisorySummary ?? '')}</p>
<h2>Bottleneck Alerts</h2><ul>${alerts || '<li>No threshold alerts triggered.</li>'}</ul>
</body></html>`;
}

export async function generateSimulationReport(id, format = 'json') {
  const simulation = await resolveSimulation(id);
  const safeName = `medibalance-${String(simulation._id)}-${simulation.scenarioKey}`;
  if (format === 'csv') {
    return { filename: `${safeName}.csv`, contentType: 'text/csv; charset=utf-8', body: buildSimulationCsv(simulation) };
  }
  if (format === 'html') {
    return { filename: `${safeName}.html`, contentType: 'text/html; charset=utf-8', body: buildSimulationHtml(simulation) };
  }
  return {
    filename: `${safeName}.json`,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(
      {
        name: simulation.name,
        scenarioKey: simulation.scenarioKey,
        seed: simulation.seed,
        horizonMinutes: simulation.horizonMinutes,
        createdAt: simulation.createdAt,
        advisory: true,
        disclaimer: ADVISORY_DISCLAIMER,
        results: simulation.results,
        comparison: simulation.comparison,
        alerts: simulation.alerts,
      },
      null,
      2,
    ),
  };
}

export async function generateSummaryReport(format = 'json') {
  const simulations = await Simulation.find()
    .sort({ createdAt: -1 })
    .limit(50)
    .select('name scenarioKey seed horizonMinutes createdAt results comparison')
    .lean();

  const rows = [['Simulation', 'Scenario', 'Seed', 'Fixed Avg Wait', 'Smart Avg Wait', 'Fixed Unmet %', 'Smart Unmet %', 'Smart Util %']];
  for (const s of simulations) {
    rows.push([
      s.name, s.scenarioKey, s.seed,
      s.results?.fixed?.summary?.avgWaitMinutes ?? 0,
      s.results?.smart?.summary?.avgWaitMinutes ?? 0,
      s.results?.fixed?.summary?.unmetDemandPct ?? 0,
      s.results?.smart?.summary?.unmetDemandPct ?? 0,
      s.results?.smart?.utilization?.overall ?? 0,
    ]);
  }
  if (format === 'csv') {
    return {
      filename: 'medibalance-summary.csv',
      contentType: 'text/csv; charset=utf-8',
      body: toCsv([['MediBalance Advisory Simulation Summary'], ['Disclaimer', ADVISORY_DISCLAIMER], [], ...rows]),
    };
  }
  if (format === 'html') {
    const bodyRows = rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('');
    return {
      filename: 'medibalance-summary.html',
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html><head><meta charset="utf-8"><title>MediBalance Advisory Summary</title></head><body>
        <h1>MediBalance — Advisory Simulation Summary</h1>
        <div class="banner">${escapeHtml(ADVISORY_DISCLAIMER)}</div>
        <table border="1" cellpadding="6"><thead><tr>${rows[0].map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead><tbody>${bodyRows}</tbody></table>
      </body></html>`,
    };
  }
  return {
    filename: 'medibalance-summary.json',
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify({ advisory: true, disclaimer: ADVISORY_DISCLAIMER, simulations }, null, 2),
  };
}

export async function listReportableSimulations() {
  const items = await Simulation.find()
    .sort({ createdAt: -1 })
    .limit(50)
    .select('name scenarioKey seed createdAt comparison')
    .lean();
  return { items, advisory: true, disclaimer: ADVISORY_DISCLAIMER };
}

export function validateReportFormat(format) {
  if (!['json', 'csv', 'html'].includes(format)) {
    throw ApiError.badRequest('format must be one of json, csv, html.');
  }
}
