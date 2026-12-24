import { resolveSimulation } from './simulation.service.js';
import { Simulation } from '../models/Simulation.js';
import { ADVISORY_DISCLAIMER } from '../engine/constants.js';

const advisory = { advisory: true, disclaimer: ADVISORY_DISCLAIMER };

export async function getOverview(simulationId) {
  const simulation = await resolveSimulation(simulationId);
  return {
    simulationId: String(simulation._id),
    name: simulation.name,
    scenarioKey: simulation.scenarioKey,
    summary: {
      fixed: simulation.results.fixed.summary,
      smart: simulation.results.smart.summary,
    },
    utilization: {
      fixed: simulation.results.fixed.utilization,
      smart: simulation.results.smart.utilization,
    },
    unmetDemand: {
      fixed: simulation.results.fixed.unmetDemand,
      smart: simulation.results.smart.unmetDemand,
    },
    comparison: simulation.comparison,
    alerts: simulation.alerts,
    ...advisory,
  };
}

export async function getUtilization(simulationId) {
  const simulation = await resolveSimulation(simulationId);
  return {
    simulationId: String(simulation._id),
    fixed: simulation.results.fixed.utilization,
    smart: simulation.results.smart.utilization,
    comparison: {
      overallPct: simulation.comparison.overallUtilizationPct,
      icuPct: simulation.comparison.icuUtilizationPct,
      staffPct: simulation.comparison.staffUtilizationPct,
      equipmentPct: simulation.comparison.equipmentUtilizationPct,
    },
    ...advisory,
  };
}

export async function getWaitingTimes(simulationId) {
  const simulation = await resolveSimulation(simulationId);
  return {
    simulationId: String(simulation._id),
    fixed: {
      summary: simulation.results.fixed.summary,
      histogram: simulation.results.fixed.waitingTimeHistogram,
      byPriority: byPriorityWait(simulation.results.fixed.outcomes),
    },
    smart: {
      summary: simulation.results.smart.summary,
      histogram: simulation.results.smart.waitingTimeHistogram,
      byPriority: byPriorityWait(simulation.results.smart.outcomes),
    },
    comparison: {
      avgWaitMinutes: simulation.comparison.avgWaitMinutes,
      medianWaitMinutes: simulation.comparison.medianWaitMinutes,
      p90WaitMinutes: simulation.comparison.p90WaitMinutes,
    },
    ...advisory,
  };
}

function byPriorityWait(outcomes) {
  const groups = {};
  for (const outcome of outcomes) {
    const key = outcome.priority ?? 'UNKNOWN';
    if (!groups[key]) groups[key] = { allocated: 0, unallocated: 0, totalWaitMinutes: 0, maxWaitMinutes: 0 };
    const group = groups[key];
    if (outcome.allocated) {
      group.allocated++;
      group.totalWaitMinutes += outcome.waitMinutes;
      group.maxWaitMinutes = Math.max(group.maxWaitMinutes, outcome.waitMinutes);
    } else {
      group.unallocated++;
    }
  }
  for (const group of Object.values(groups)) {
    group.avgWaitMinutes = group.allocated
      ? Math.round((group.totalWaitMinutes / group.allocated) * 100) / 100
      : 0;
  }
  return groups;
}

export async function getUnmetDemand(simulationId) {
  const simulation = await resolveSimulation(simulationId);
  return {
    simulationId: String(simulation._id),
    fixed: simulation.results.fixed.unmetDemand,
    smart: simulation.results.smart.unmetDemand,
    fixedReasonCodes: simulation.results.fixed.reasonCodes,
    smartReasonCodes: simulation.results.smart.reasonCodes,
    waitingList: {
      fixed: simulation.results.fixed.waitingListAtHorizon,
      smart: simulation.results.smart.waitingListAtHorizon,
    },
    comparison: {
      unmetDemandCount: simulation.comparison.unmetDemandCount,
      unmetDemandPct: simulation.comparison.unmetDemandPct,
    },
    ...advisory,
  };
}

export async function getComparison(simulationId) {
  const simulation = await resolveSimulation(simulationId);
  return {
    simulationId: String(simulation._id),
    name: simulation.name,
    scenarioKey: simulation.scenarioKey,
    comparison: simulation.comparison,
    alerts: simulation.alerts,
    ...advisory,
  };
}

export async function getTrend(limit = 10) {
  const simulations = await Simulation.find()
    .sort({ createdAt: -1 })
    .limit(Math.min(limit, 30))
    .select('name scenarioKey createdAt results comparison')
    .lean();
  return {
    items: simulations
      .slice()
      .reverse()
      .map((s) => ({
        id: String(s._id),
        name: s.name,
        scenarioKey: s.scenarioKey,
        createdAt: s.createdAt,
        fixedAvgWait: s.results?.fixed?.summary?.avgWaitMinutes ?? 0,
        smartAvgWait: s.results?.smart?.summary?.avgWaitMinutes ?? 0,
        fixedUnmetPct: s.results?.fixed?.summary?.unmetDemandPct ?? 0,
        smartUnmetPct: s.results?.smart?.summary?.unmetDemandPct ?? 0,
        overallUtilization: s.results?.smart?.utilization?.overall ?? 0,
      })),
    ...advisory,
  };
}
