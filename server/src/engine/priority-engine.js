/**
 * Fictional patient priority rule engine (pure, deterministic).
 * Priority categories are predefined fictional simulation labels, NOT medically validated triage.
 */

import { DEFAULT_PRIORITY_CATEGORIES } from './constants.js';

export function normalizePriorityPolicy(policy) {
  const categories =
    Array.isArray(policy?.categories) && policy.categories.length > 0
      ? policy.categories
      : DEFAULT_PRIORITY_CATEGORIES;

  return [...categories].sort(
    (a, b) =>
      Number(b.weight ?? 0) - Number(a.weight ?? 0) ||
      Number(a.rank ?? 0) - Number(b.rank ?? 0) ||
      String(a.code).localeCompare(String(b.code)),
  );
}

export function getPriorityRankMap(policy) {
  const map = new Map();
  normalizePriorityPolicy(policy).forEach((category, index) => {
    map.set(category.code, { ...category, order: index, weight: Number(category.weight ?? 0) });
  });
  return map;
}

export function comparePriority(a, b, rankMap) {
  const pa = rankMap.get(a.priority);
  const pb = rankMap.get(b.priority);
  const wa = pa ? pa.weight : -1;
  const wb = pb ? pb.weight : -1;
  return (
    wb - wa ||
    Number(a.arrivalMinute ?? 0) - Number(b.arrivalMinute ?? 0) ||
    String(a.id ?? a.mrn ?? '').localeCompare(String(b.id ?? b.mrn ?? ''))
  );
}

/** Smart strategy ordering: fictional priority weight desc, arrival asc, deterministic id tie-break. */
export function sortByPriority(patients, policy) {
  const rankMap = getPriorityRankMap(policy);
  return [...patients].sort((a, b) => comparePriority(a, b, rankMap));
}

/** Fixed strategy ordering: strict FIFO by arrival time, then deterministic id tie-break. */
export function sortFifo(patients) {
  return [...patients].sort(
    (a, b) =>
      Number(a.arrivalMinute ?? 0) - Number(b.arrivalMinute ?? 0) ||
      String(a.id ?? a.mrn ?? '').localeCompare(String(b.id ?? b.mrn ?? '')),
  );
}
