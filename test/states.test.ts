import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXECUTION_TRANSITIONS,
  nextState,
  REQUEST_TRANSITIONS,
  REVISION_TRANSITIONS,
  type Actor,
  type RevisionEvent,
  type Transition,
} from '../src/shared/states.ts';
import type { RevisionState } from '../src/shared/types.ts';

function run<S extends string, E extends string>(table: readonly Transition<S, E>[], start: S, steps: [E, Actor][]): S {
  let s = start;
  for (const [event, actor] of steps) {
    const r = nextState(table, s, event, actor);
    assert.ok(r.ok, `${s} --${event}/${actor}--> rejected`);
    s = r.to;
  }
  return s;
}

test('SM01 request: submit, estimate, negotiate, agree, resolve', () => {
  assert.equal(
    run(REQUEST_TRANSITIONS, 'Submitted', [
      ['begin_review', 'provider'],
      ['publish', 'provider'],
      ['needs_review', 'service'], // counter, stale or expired revision
      ['publish', 'provider'],
      ['agree', 'provider'],
      ['verified', 'service'],
    ]),
    'Resolved',
  );
  assert.equal(run(REQUEST_TRANSITIONS, 'Agreed', [['material_change', 'service']]), 'Estimating');
  for (const s of ['Submitted', 'Estimating', 'Negotiating'] as const) {
    assert.equal(run(REQUEST_TRANSITIONS, s, [['withdraw', 'client']]), 'Withdrawn');
  }
});

test('SM01 request: no withdrawal after agreement, no execution from a client click', () => {
  assert.deepEqual(nextState(REQUEST_TRANSITIONS, 'Agreed', 'withdraw', 'client').ok, false);
  assert.deepEqual(nextState(REQUEST_TRANSITIONS, 'Negotiating', 'agree', 'client'), {
    ok: false, error: 'WRONG_ACTOR', from: 'Negotiating', event: 'agree',
  });
  assert.equal(nextState(REQUEST_TRANSITIONS, 'Withdrawn', 'begin_review', 'provider').ok, false);
});

test('SM02 revision: draft, publish, accept, confirm, and stale paths', () => {
  assert.equal(
    run(REVISION_TRANSITIONS, 'Draft', [['publish', 'provider'], ['accept', 'client'], ['confirm', 'provider']]),
    'Confirmed',
  );
  for (const [event, actor, to] of [
    ['counter', 'client', 'Countered'],
    ['withdraw', 'client', 'Withdrawn'],
    ['expire', 'service', 'Expired'],
    ['material_change', 'service', 'Stale'],
  ] as const) {
    assert.equal(run(REVISION_TRANSITIONS, 'Published', [[event, actor]]), to);
  }
  assert.equal(run(REVISION_TRANSITIONS, 'Accepted', [['material_change', 'service']]), 'Stale');
  assert.equal(run(REVISION_TRANSITIONS, 'Confirmed', [['material_change', 'service']]), 'Stale');
});

test('SM02 revision: illegal moves are rejected', () => {
  const bad: [RevisionState, RevisionEvent, Actor][] = [
    ['Draft', 'accept', 'client'], // never accept unpublished terms
    ['Accepted', 'withdraw', 'client'], // withdrawal is before acceptance only
    ['Accepted', 'counter', 'client'],
    ['Accepted', 'expire', 'service'], // expiry is checked at acceptance
    ['Stale', 'accept', 'client'],
    ['Stale', 'confirm', 'provider'],
    ['Countered', 'accept', 'client'],
    ['Expired', 'accept', 'client'],
    ['Withdrawn', 'publish', 'provider'],
  ];
  for (const [from, event, actor] of bad) {
    assert.equal(nextState(REVISION_TRANSITIONS, from, event, actor).ok, false, `${from} ${event}`);
  }
  assert.equal(nextState(REVISION_TRANSITIONS, 'Published', 'accept', 'provider').ok, false);
  assert.equal(nextState(REVISION_TRANSITIONS, 'Accepted', 'confirm', 'client').ok, false);
});

test('SM03 execution: happy path and reconcile before retry', () => {
  assert.equal(
    run(EXECUTION_TRANSITIONS, 'Pending', [['start', 'service'], ['writes_done', 'service'], ['all_match', 'service']]),
    'Verified',
  );
  assert.equal(
    run(EXECUTION_TRANSITIONS, 'Pending', [
      ['start', 'service'],
      ['partial', 'service'],
      ['inspect', 'provider'],
      ['retry_missing', 'provider'],
      ['unknown', 'service'],
      ['inspect', 'provider'],
      ['reread', 'service'],
      ['all_match', 'service'],
    ]),
    'Verified',
  );
  assert.equal(run(EXECUTION_TRANSITIONS, 'Pending', [['preflight_failed', 'service'], ['inspect', 'provider']]), 'Reconciling');
});

test('SM03 execution: no verification without readback, no retry before inspection', () => {
  assert.equal(nextState(EXECUTION_TRANSITIONS, 'Applying', 'all_match', 'service').ok, false);
  assert.equal(nextState(EXECUTION_TRANSITIONS, 'Partial', 'retry_missing', 'provider').ok, false);
  assert.equal(nextState(EXECUTION_TRANSITIONS, 'Unknown', 'start', 'service').ok, false);
  assert.equal(nextState(EXECUTION_TRANSITIONS, 'Verified', 'start', 'service').ok, false);
});

test('every transition table row is unique by (from, event)', () => {
  for (const table of [REQUEST_TRANSITIONS, REVISION_TRANSITIONS, EXECUTION_TRANSITIONS]) {
    const keys = table.map((t) => `${t.from}:${t.event}`);
    assert.equal(new Set(keys).size, keys.length);
  }
});
