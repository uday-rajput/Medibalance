/**
 * Fixed vs Smart comparison builder (pure, advisory).
 */

import { ADVISORY_DISCLAIMER } from './constants.js';
import { round } from './metrics.js';

function deltaFor(fixedValue, smartValue, { lowerIsBetter = true } = {}) {
  const fixed = round(fixedValue ?? 0);
  const smart = round(smartValue ?? 0);
  const delta = round(smart - fixed);
  const improvementPct =
    fixed > 0 ? round(((fixed - smart) / fixed) * 100 * (lowerIsBetter ? 1 : -1)) : 0;
  return {
    fixed,
    smart,
    delta,
    improvementPct,
    direction: delta === 0 ? 'neutral' : (delta < 0) === lowerIsBetter ? 'improved' : 'worsened',
  };
}

export function compareResults(fixed, smart) {
  const comparison = {
    avgWaitMinutes: deltaFor(fixed.summary.avgWaitMinutes, smart.summary.avgWaitMinutes),
    medianWaitMinutes: deltaFor(fixed.summary.medianWaitMinutes, smart.summary.medianWaitMinutes),
    p90WaitMinutes: deltaFor(fixed.summary.p90WaitMinutes, smart.summary.p90WaitMinutes),
    unmetDemandCount: deltaFor(fixed.summary.unallocatedCount, smart.summary.unallocatedCount),
    unmetDemandPct: deltaFor(fixed.summary.unmetDemandPct, smart.summary.unmetDemandPct),
    overallUtilizationPct: deltaFor(fixed.utilization.overall, smart.utilization.overall, {
      lowerIsBetter: false,
    }),
    icuUtilizationPct: deltaFor(fixed.utilization.beds.icu, smart.utilization.beds.icu, {
      lowerIsBetter: false,
    }),
    staffUtilizationPct: deltaFor(fixed.utilization.staff.overall, smart.utilization.staff.overall, {
      lowerIsBetter: false,
    }),
    equipmentUtilizationPct: deltaFor(
      fixed.utilization.equipment.overall,
      smart.utilization.equipment.overall,
      { lowerIsBetter: false },
    ),
  };

  const waitReduction = comparison.avgWaitMinutes.improvementPct;
  const unmetReduction = comparison.unmetDemandPct.improvementPct;
  let advisorySummary;
  if (unmetReduction > 0 || waitReduction > 0) {
    advisorySummary =
      `On this synthetic surge, Smart reduced average waiting time by ${waitReduction}% ` +
      `and unmet demand by ${unmetReduction}% relative to Fixed FIFO first-fit. ` +
      `Utilisation differences reflect how each strategy preserves scarce capacity.`;
  } else if (unmetReduction < 0 || waitReduction < 0) {
    advisorySummary =
      `On this synthetic surge, Fixed FIFO matched or outperformed Smart on waiting time or unmet demand ` +
      `(waiting ${waitReduction}%, unmet demand ${unmetReduction}%). ` +
      `Review the reason-code and utilisation breakdown before drawing conclusions.`;
  } else {
    advisorySummary =
      'Fixed and Smart produced equivalent waiting-time and unmet-demand outcomes on this synthetic surge, ' +
      'suggesting capacity was sufficient or the same constraint dominated both strategies.';
  }

  return {
    ...comparison,
    advisorySummary,
    advisory: true,
    disclaimer: ADVISORY_DISCLAIMER,
  };
}
