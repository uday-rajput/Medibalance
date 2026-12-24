import React from 'react';
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis, Cell,
} from 'recharts';

const COLORS = ['#0f2544', '#0d9488', '#f59e0b', '#ef4444', '#6366f1'];
const axisStyle = { fontSize: 11, fill: '#64748b' };

function ChartBox({ height = 280, children }) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

export function WaitComparisonChart({ comparison }) {
  if (!comparison?.avgWaitMinutes) return null;
  const data = [
    { metric: 'Average', Fixed: comparison.avgWaitMinutes.fixed, Smart: comparison.avgWaitMinutes.smart },
    { metric: 'Median', Fixed: comparison.medianWaitMinutes.fixed, Smart: comparison.medianWaitMinutes.smart },
    { metric: 'P90', Fixed: comparison.p90WaitMinutes.fixed, Smart: comparison.p90WaitMinutes.smart },
  ];
  return (
    <ChartBox>
      <BarChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="metric" tick={axisStyle} />
        <YAxis tick={axisStyle} unit="m" />
        <Tooltip formatter={(v) => `${v} min`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Fixed" fill="#94a3b8" radius={[4, 4, 0, 0]} />
        <Bar dataKey="Smart" fill="#0d9488" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartBox>
  );
}

export function UtilizationChart({ utilization }) {
  if (!utilization) return null;
  const data = [
    { category: 'Beds', Fixed: utilization.fixed?.beds?.overall ?? 0, Smart: utilization.smart?.beds?.overall ?? 0 },
    { category: 'ICU Beds', Fixed: utilization.fixed?.beds?.icu ?? 0, Smart: utilization.smart?.beds?.icu ?? 0 },
    { category: 'Staff', Fixed: utilization.fixed?.staff?.overall ?? 0, Smart: utilization.smart?.staff?.overall ?? 0 },
    { category: 'Equipment', Fixed: utilization.fixed?.equipment?.overall ?? 0, Smart: utilization.smart?.equipment?.overall ?? 0 },
    { category: 'Overall', Fixed: utilization.fixed?.overall ?? 0, Smart: utilization.smart?.overall ?? 0 },
  ];
  return (
    <ChartBox>
      <BarChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="category" tick={axisStyle} />
        <YAxis tick={axisStyle} domain={[0, 100]} unit="%" />
        <Tooltip formatter={(v) => `${v}%`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Fixed" fill="#0f2544" radius={[4, 4, 0, 0]} />
        <Bar dataKey="Smart" fill="#14b8a6" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartBox>
  );
}

export function UnmetDemandChart({ summary }) {
  const data = [
    { name: 'Fixed', Met: summary?.fixed?.allocatedCount ?? 0, Unmet: summary?.fixed?.unallocatedCount ?? 0 },
    { name: 'Smart', Met: summary?.smart?.allocatedCount ?? 0, Unmet: summary?.smart?.unallocatedCount ?? 0 },
  ];
  return (
    <ChartBox height={240}>
      <BarChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={axisStyle} />
        <YAxis tick={axisStyle} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Met" stackId="a" fill="#0d9488" />
        <Bar dataKey="Unmet" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartBox>
  );
}

export function ReasonCodesChart({ byReasonCode = {} }) {
  const data = Object.entries(byReasonCode)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([code, count]) => ({ code: code.replaceAll('_', ' '), count }));
  if (!data.length) return null;
  return (
    <ChartBox height={240}>
      <BarChart data={data} layout="vertical" margin={{ top: 5, right: 25, left: 80, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis type="number" tick={axisStyle} />
        <YAxis type="category" dataKey="code" tick={{ fontSize: 10, fill: '#64748b' }} width={80} />
        <Tooltip />
        <Bar dataKey="count" fill="#f59e0b" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ChartBox>
  );
}

export function TrendChart({ items = [] }) {
  if (!items.length) return null;
  const data = items.map((s) => ({
    name: new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
      ' ' + new Date(s.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
    Fixed: s.fixedAvgWait,
    Smart: s.smartAvgWait,
    FixedUnmet: s.fixedUnmetPct,
    SmartUnmet: s.smartUnmetPct,
  }));
  return (
    <ChartBox>
      <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={axisStyle} />
        <YAxis tick={axisStyle} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="Fixed" stroke="#94a3b8" strokeWidth={2} />
        <Line type="monotone" dataKey="Smart" stroke="#0d9488" strokeWidth={2} />
      </LineChart>
    </ChartBox>
  );
}

export function AvailabilityPieChart({ summary }) {
  const data = [
    { name: 'Beds', value: summary?.beds?.available ?? 0 },
    { name: 'Staff', value: summary?.staff?.available ?? 0 },
    { name: 'Equipment', value: summary?.equipment?.available ?? 0 },
  ].filter((d) => d.value > 0);
  if (!data.length) return null;
  return (
    <ChartBox height={240}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
          {data.map((entry, idx) => <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />)}
        </Pie>
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ChartBox>
  );
}
