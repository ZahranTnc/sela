// Builds a SolverInput from the shared CapacityPlan and Baseline (src/shared/types.ts, CD01).
// Unknown stays unknown (F1, N4): a null hour, rate, purchase limit, calendar or schedule
// is left out of the solver input, never turned into zero.
import type { Baseline, CapacityPlan, Money, SkillHours } from '../shared/types.ts';
import type { Hours, SolverInput, WorkItem } from './types.ts';

/** Keeps the known values only. */
function known(h: SkillHours): Partial<Hours> {
  const out: Partial<Hours> = {};
  for (const [skill, v] of Object.entries(h)) if (v !== null) out[skill] = v;
  return out;
}

// shortcut: assumes 2 decimal minor units (USD, EUR); use the currency's ISO 4217 exponent for others.
const major = (m: Money) => m.minor / 100;

// shortcut: the solver models a constant daily burn, so each skill takes the largest planned day
// (the last day of an item can be shorter, which the solver's max(0, ...) already covers).
// Upgrade the solver to consume the dated schedule if plans with uneven daily burn appear.
function dailyBurn(skills: string[], schedule: { hours: Record<string, number> }[]): Hours {
  return Object.fromEntries(skills.map((s) => [s, Math.max(0, ...schedule.map((d) => d.hours[s] ?? 0))]));
}

export function toSolverInput(plan: CapacityPlan, baseline: Baseline, opts: { staffingConfirmed?: boolean } = {}): SolverInput {
  const issue = new Map(baseline.issues.map((i) => [i.issueKey, i]));
  const items: WorkItem[] = plan.issues.map((e) => {
    const snap = issue.get(e.issueKey);
    const unresolved = (snap?.dependsOn ?? []).filter((k) => issue.get(k)?.access !== 'readable');
    return {
      id: e.issueKey,
      name: snap?.summary ?? e.issueKey,
      remaining: known(e.remainingHours),
      ...(e.schedule ? { dailyProgress: dailyBurn(plan.skills, e.schedule) } : {}),
      cancellationEffort: e.cancellationHours,
      ...(snap?.dependsOn.length ? { dependsOn: snap.dependsOn } : {}),
      ...(unresolved.length ? { unresolvedLinks: unresolved } : {}),
      ...(snap?.statusCategory === 'done' ? { completed: true } : {}),
    };
  });
  const req = issue.get(plan.requested.issueKey);
  return {
    snapshotDate: plan.asOf,
    ...(plan.workingDays ? { calendar: [...plan.workingDays] } : {}),
    currency: plan.currency,
    skills: [...plan.skills],
    request: {
      id: plan.requested.issueKey,
      hours: known(plan.requested.hours) as Hours,
      ...(req?.dependsOn.length ? { dependsOn: req.dependsOn } : {}),
    },
    spare: known(plan.spareHours),
    purchase: Object.fromEntries(
      plan.skills.map((s) => {
        const rate = plan.rates[s];
        const max = plan.purchasableHours[s];
        return [s, { ...(rate ? { rate: major(rate) } : {}), ...(max != null ? { maxHours: max } : {}) }];
      }),
    ),
    items,
    locks: [...plan.providerLocks],
    ...(opts.staffingConfirmed ? { staffingConfirmed: true } : {}),
  };
}
