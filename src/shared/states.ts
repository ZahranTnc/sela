// State machines SM01 (request), SM02 (offer revision), SM03 (execution),
// transcribed from SRS §05 and Team Pack §03. Guards that need data (identity,
// option id, snapshot comparison) live in the workflow code that calls these.
import type { ExecutionState, RequestState, RevisionState } from './types.ts';

export type Actor = 'client' | 'provider' | 'service';

export interface Transition<S extends string, E extends string> {
  from: S;
  event: E;
  to: S;
  actor: Actor;
  /** Source row, for traceability. */
  rule: string;
}

export type RequestEvent =
  | 'begin_review'
  | 'publish'
  | 'needs_review'
  | 'withdraw'
  | 'agree'
  | 'material_change'
  | 'verified';

export const REQUEST_TRANSITIONS: readonly Transition<RequestState, RequestEvent>[] = [
  { from: 'Submitted', event: 'begin_review', to: 'Estimating', actor: 'provider', rule: 'SM01 Client submits. Provider begins review.' },
  { from: 'Estimating', event: 'publish', to: 'Negotiating', actor: 'provider', rule: 'SM01 Publish.' },
  // "A counter, stale or expired revision requires review."
  { from: 'Negotiating', event: 'needs_review', to: 'Estimating', actor: 'service', rule: 'SM01 Counter, stale or expired revision requires review.' },
  // "Client withdraws before accepting. Retire any open offer."
  { from: 'Submitted', event: 'withdraw', to: 'Withdrawn', actor: 'client', rule: 'SM01 Withdraw before accepting.' },
  { from: 'Estimating', event: 'withdraw', to: 'Withdrawn', actor: 'client', rule: 'SM01 Withdraw before accepting.' },
  { from: 'Negotiating', event: 'withdraw', to: 'Withdrawn', actor: 'client', rule: 'SM01 Withdraw before accepting.' },
  { from: 'Negotiating', event: 'agree', to: 'Agreed', actor: 'provider', rule: 'SM01 Both agree. Agreed until verified.' },
  { from: 'Agreed', event: 'material_change', to: 'Estimating', actor: 'service', rule: 'SM01 Return to estimation if material terms change after reconciliation.' },
  { from: 'Agreed', event: 'verified', to: 'Resolved', actor: 'service', rule: 'SM03 Verified. Request becomes Resolved.' },
];

export type RevisionEvent =
  | 'publish'
  | 'accept'
  | 'counter'
  | 'withdraw'
  | 'expire'
  | 'confirm'
  | 'material_change';

export const REVISION_TRANSITIONS: readonly Transition<RevisionState, RevisionEvent>[] = [
  { from: 'Draft', event: 'publish', to: 'Published', actor: 'provider', rule: 'SM02 Publish immutable options.' },
  { from: 'Published', event: 'accept', to: 'Accepted', actor: 'client', rule: 'SM02 Client chooses one valid option.' },
  { from: 'Published', event: 'counter', to: 'Countered', actor: 'client', rule: 'SM02 Before acceptance, counter.' },
  { from: 'Published', event: 'withdraw', to: 'Withdrawn', actor: 'client', rule: 'SM02 Before acceptance, withdraw.' },
  { from: 'Published', event: 'expire', to: 'Expired', actor: 'service', rule: 'SM02 Before acceptance, reach explicit expiry.' },
  // SRS §05: "Any material change freezes that offer"; PRD §07 marks a waiting offer for review.
  { from: 'Published', event: 'material_change', to: 'Stale', actor: 'service', rule: 'SRS §05 Any material change freezes that offer.' },
  { from: 'Accepted', event: 'confirm', to: 'Confirmed', actor: 'provider', rule: 'SM02 Provider confirms the accepted option.' },
  { from: 'Accepted', event: 'material_change', to: 'Stale', actor: 'service', rule: 'SM02 Material change invalidates consent.' },
  { from: 'Confirmed', event: 'material_change', to: 'Stale', actor: 'service', rule: 'SM02 Material change invalidates consent.' },
];

export type ExecutionEvent =
  | 'start'
  | 'preflight_failed'
  | 'writes_done'
  | 'partial'
  | 'unknown'
  | 'failed'
  | 'inspect'
  | 'retry_missing'
  | 'reread'
  | 'all_match';

export const EXECUTION_TRANSITIONS: readonly Transition<ExecutionState, ExecutionEvent>[] = [
  { from: 'Pending', event: 'start', to: 'Applying', actor: 'service', rule: 'SM03 Recheck access and snapshot. Apply exact edits.' },
  { from: 'Pending', event: 'preflight_failed', to: 'Failed', actor: 'service', rule: 'SM03 Failed preflight.' },
  { from: 'Applying', event: 'writes_done', to: 'Checking', actor: 'service', rule: 'SM03 Apply exact edits and reread.' },
  { from: 'Applying', event: 'partial', to: 'Partial', actor: 'service', rule: 'SM03 Partial edit.' },
  { from: 'Applying', event: 'unknown', to: 'Unknown', actor: 'service', rule: 'SM03 Unknown result; a timeout is unknown until readback.' },
  { from: 'Applying', event: 'failed', to: 'Failed', actor: 'service', rule: 'SM03 Failed edit.' },
  { from: 'Checking', event: 'partial', to: 'Partial', actor: 'service', rule: 'SM03 Readback shows a partial edit.' },
  { from: 'Checking', event: 'unknown', to: 'Unknown', actor: 'service', rule: 'SM03 Readback could not confirm.' },
  { from: 'Checking', event: 'all_match', to: 'Verified', actor: 'service', rule: 'SM03 All edits match, staffing confirmed, zero deficit.' },
  { from: 'Failed', event: 'inspect', to: 'Reconciling', actor: 'provider', rule: 'SM03 Inspect before retry.' },
  { from: 'Partial', event: 'inspect', to: 'Reconciling', actor: 'provider', rule: 'SM03 Inspect before retry.' },
  { from: 'Unknown', event: 'inspect', to: 'Reconciling', actor: 'provider', rule: 'SM03 Inspect before retry.' },
  // SRS §05: "Retry only missing edits after reconciling prior writes."
  { from: 'Reconciling', event: 'retry_missing', to: 'Applying', actor: 'provider', rule: 'SRS §05 Retry only missing edits after reconciling.' },
  { from: 'Reconciling', event: 'reread', to: 'Checking', actor: 'service', rule: 'SRS §05 Reconcile prior writes by readback.' },
];

export type TransitionResult<S> =
  | { ok: true; to: S; rule: string }
  | { ok: false; error: 'INVALID_TRANSITION' | 'WRONG_ACTOR'; from: S; event: string };

export function nextState<S extends string, E extends string>(
  table: readonly Transition<S, E>[],
  from: S,
  event: E,
  actor: Actor,
): TransitionResult<S> {
  const row = table.find((t) => t.from === from && t.event === event);
  if (!row) return { ok: false, error: 'INVALID_TRANSITION', from, event };
  if (row.actor !== actor) return { ok: false, error: 'WRONG_ACTOR', from, event };
  return { ok: true, to: row.to, rule: row.rule };
}

/** Revisions in these states can never be accepted or executed again. */
export const UNUSABLE_REVISION_STATES: readonly RevisionState[] = ['Countered', 'Withdrawn', 'Expired', 'Stale'];
export const TERMINAL_REQUEST_STATES: readonly RequestState[] = ['Withdrawn', 'Resolved'];
