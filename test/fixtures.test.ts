import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atlasProviderView, atlasRevision2Draft, REQUESTED_ISSUE } from '../src/fixtures/atlas.ts';
import { atlasClientView } from '../src/fixtures/atlas-client.ts';
import { toClientView } from '../src/shared/redact.ts';
import { OPERATION_ROLES } from '../src/shared/api.ts';
import type { CapacityPlan } from '../src/shared/types.ts';

// Keys that carry rates, raw hours, internal notes or Jira internals (F8, T7, T10).
const FORBIDDEN_KEYS = [
  'rates', 'remainingHours', 'hours', 'spareHours', 'spareHoursUsed', 'recoveredHours',
  'remainingDeficit', 'addedCost', 'internalNotes', 'schedule', 'issueKeys', 'issueKey',
  'issueChanges', 'modelInputs', 'budgetCap', 'purchasableHours', 'providerLocks',
  'cancellationHours', 'clientAccountId', 'capacityOnly', 'exceptions', 'overrides',
];

function allKeys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => allKeys(v, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      allKeys(v, out);
    }
  }
  return out;
}

test('provider and client views load the same 24h request', () => {
  const provider = atlasProviderView();
  const client = toClientView(provider);
  const hours = provider.capacityPlan!.requested.hours;
  assert.equal(provider.capacityPlan!.requested.issueKey, REQUESTED_ISSUE);
  assert.equal((hours.backend ?? NaN) + (hours.frontend ?? NaN), 24);
  assert.deepEqual(hours, { backend: 16, frontend: 8 });
  assert.equal(client.requestId, provider.request.id);
  assert.equal(atlasClientView.requestId, provider.request.id);
  assert.equal(client.offer?.revisionId, provider.request.currentRevisionId);
  assert.equal(client.offer?.options[0].optionId, provider.revisions[0].options[0].optionId);
});

test('redacted client fixture equals toClientView of the provider fixture', () => {
  assert.deepEqual(toClientView(atlasProviderView()), atlasClientView);
});

test('client payload excludes rates, raw hours and internal notes', () => {
  const provider = atlasProviderView();
  const payload = JSON.stringify(toClientView(provider));
  const keys = allKeys(JSON.parse(payload));
  for (const k of FORBIDDEN_KEYS) assert.ok(!keys.has(k), `client payload has key ${k}`);
  const notes = [...provider.capacityPlan!.internalNotes, ...provider.revisions[0].internalNotes];
  for (const n of notes) assert.ok(!payload.includes(n), `client payload leaks note: ${n}`);
  assert.ok(!/\bAT-\d+\b/.test(payload), 'client payload leaks Jira issue keys');
  assert.ok(!payload.includes('10000'), 'client payload leaks the $100 rate');
  // The provider view does carry them, so the check above is meaningful.
  assert.ok(allKeys(provider).has('rates'));
});

test('draft revisions and unpriced options never reach the client', () => {
  const view = atlasProviderView();
  const draft = atlasRevision2Draft();
  view.revisions.push(draft);
  view.request.currentRevisionId = draft.revisionId;
  view.request.state = 'Estimating';
  let client = toClientView(view);
  assert.equal(client.offer, null);
  assert.equal(client.status, 'Awaiting estimate');

  draft.state = 'Published'; // published but customerPrice still null
  client = toClientView(view);
  assert.equal(client.offer, null);
});

test('client status follows the request state', () => {
  const view = atlasProviderView();
  view.request.state = 'Withdrawn';
  assert.equal(toClientView(view).status, 'Withdrawn');
  assert.equal(toClientView(view).offer, null);
  view.request.state = 'Agreed';
  assert.equal(toClientView(view).status, 'Pending resolution');
  view.request.state = 'Resolved';
  assert.equal(toClientView(view).status, 'Verified');
});

// Recoverable hours per SRS §04: remaining minus planned work done before the
// decision day, floored at zero, minus cancellation effort, plus spare once.
function yieldOn(plan: CapacityPlan, day: string, deferred: string[]) {
  const total: Record<string, number> = {};
  for (const skill of plan.skills) {
    let sum = plan.spareHours[skill] ?? NaN;
    for (const key of deferred) {
      const e = plan.issues.find((i) => i.issueKey === key)!;
      const done = (e.schedule ?? []).filter((s) => s.date < day).reduce((t, s) => t + (s.hours[skill] ?? 0), 0);
      sum += Math.max(0, (e.remainingHours[skill] ?? NaN) - done) - e.cancellationHours[skill];
    }
    total[skill] = sum;
  }
  return total;
}

test('fixture reproduces Team Pack A6 yields for the Dec 18 offer', () => {
  const view = atlasProviderView();
  const plan = view.capacityPlan!;
  const deferred = ['AT-202', 'AT-204', 'AT-205', 'AT-206'];
  assert.deepEqual(yieldOn(plan, '2026-12-18', deferred), { backend: 16, frontend: 9 });
  assert.deepEqual(yieldOn(plan, '2026-12-19', deferred), { backend: 12, frontend: 6 });
  // Against 16 and 8, the Dec 18 offer is 4 backend and 2 frontend hours short on Dec 19.
  const y = yieldOn(plan, '2026-12-19', deferred);
  assert.deepEqual({ backend: 16 - y.backend, frontend: 8 - y.frontend }, { backend: 4, frontend: 2 });
  const opt = view.revisions[0].options[0];
  assert.deepEqual(opt.recoveredHours, { backend: 14, frontend: 7 });
  assert.deepEqual(opt.deferredDeliverableIds.map((d) => `AT-${d.slice(2)}`), deferred);
});

test('fixture reproduces PRD T1 Dec 19 alternative: 2 backend hours, $200', () => {
  const rev2 = atlasRevision2Draft();
  const opt = rev2.options[0];
  const deferred = opt.deferredDeliverableIds.map((d) => `AT-${d.slice(2)}`);
  const y = yieldOn(rev2.modelInputs, rev2.decisionDay, deferred);
  assert.deepEqual(y, { backend: 14, frontend: 8 });
  assert.deepEqual(opt.remainingDeficit, { backend: 2, frontend: 0 });
  assert.deepEqual(opt.addedCost, { currency: 'USD', minor: 2 * 10000 });
  assert.ok(!deferred.includes('AT-207'), 'Payment audit stays protected');
  assert.equal(opt.customerPrice, null, 'only the provider sets the price');
});

test('every operation names its role by prefix', () => {
  for (const [op, role] of Object.entries(OPERATION_ROLES)) assert.ok(op.startsWith(`${role}.`), op);
});
