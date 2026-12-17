// API contract shared by the provider page, the client portal view and the
// Forge resolver. Every call is checked against site, project, participant and
// action on the server (N1). The role comes from the server's identity check,
// never from a field the caller sends (PRD §06: no role toggle).
import type {
  Baseline,
  CapacityPlan,
  ChangeRequest,
  Consent,
  CounterPreferences,
  DataMode,
  Execution,
  IsoDate,
  IsoDateTime,
  Money,
  OfferRevision,
  RequestState,
  RevisionState,
} from './types.ts';

export interface RequestContext {
  mode: DataMode;
  siteId: string;
  projectKey: string;
  accountId: string;
}

export type ApiErrorCode =
  /** Also returned for unknown ids so another client's records stay hidden (F10, T10). */
  | 'ACCESS_DENIED'
  | 'VALIDATION'
  | 'INVALID_TRANSITION'
  /** Revision id or expected state no longer current (N4, T12). */
  | 'STALE_REVISION'
  /** Another acceptance already won on this revision (A3). */
  | 'CONFLICT'
  /** Same operation id reused with a different option (SRS §08 F7, F14). */
  | 'DUPLICATE_OPERATION'
  /** Sample data or sample mode reached a live write path (SRS §01). */
  | 'SAMPLE_WRITE_BLOCKED';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ApiErrorCode; message: string } };

// ---- Provider view: everything, internal fields included. ----

export interface ProviderRequestView {
  baseline: Baseline;
  capacityPlan: CapacityPlan | null;
  request: ChangeRequest;
  revisions: OfferRevision[];
  consents: Consent[];
  execution: Execution | null;
}

// ---- Client view: allowlisted fields only (F8, F10, T7, T10). ----
// No rates, raw hours, worklogs, margin, internal notes, issue keys or
// unpublished options. Built only by toClientView() in redact.ts.

export interface ClientDeliverable {
  deliverableId: string;
  name: string;
}

export interface ClientMilestone extends ClientDeliverable {
  releaseName: string;
  status: 'planned' | 'in_progress' | 'done';
}

export interface ClientOption {
  optionId: string;
  label: string;
  added: ClientDeliverable[];
  deferred: (ClientDeliverable & { toReleaseName: string })[];
  customerPrice: Money;
  deliveryDate: IsoDate;
  assumptions: string[];
}

export interface ClientOffer {
  revisionId: string;
  version: number;
  state: RevisionState;
  currency: string;
  validUntil: IsoDateTime | null;
  options: ClientOption[];
}

export type ClientStatus =
  | 'Awaiting estimate'
  | 'Offer ready'
  | 'Accepted'
  | 'Pending resolution'
  | 'Verified'
  | 'Withdrawn';

export interface ClientRequestView {
  mode: DataMode;
  requestId: string;
  projectName: string;
  clientDisplayName: string;
  desiredOutcome: string;
  desiredDate: IsoDate | null;
  clientLocks: ClientDeliverable[];
  requestState: RequestState;
  status: ClientStatus;
  lastAgreed: {
    releaseName: string;
    targetDate: IsoDate;
    price: Money | null;
    milestones: ClientMilestone[];
  };
  offer: ClientOffer | null;
}

// ---- Operations. Resolver function keys are the property names. ----

export interface ApiContract {
  'provider.getWorkspace': { role: 'provider'; input: { requestId: string }; output: ProviderRequestView };
  'provider.beginReview': { role: 'provider'; input: { requestId: string }; output: ChangeRequest };
  'provider.publishRevision': {
    role: 'provider';
    input: { requestId: string; revisionId: string };
    output: OfferRevision;
  };
  'provider.confirmOption': {
    role: 'provider';
    input: { requestId: string; revisionId: string; optionId: string; expectedRevisionState: RevisionState };
    output: Consent;
  };
  'provider.applyChangeSet': {
    role: 'provider';
    input: { requestId: string; revisionId: string; optionId: string; operationId: string };
    output: Execution;
  };
  'client.getRequest': { role: 'client'; input: { requestId: string }; output: ClientRequestView };
  'client.submitRequest': {
    role: 'client';
    input: { desiredOutcome: string; desiredDate: IsoDate | null; clientLocks: string[] };
    output: ClientRequestView;
  };
  'client.acceptOption': {
    role: 'client';
    input: { requestId: string; revisionId: string; optionId: string; expectedRevisionState: RevisionState };
    output: ClientRequestView;
  };
  'client.counter': {
    role: 'client';
    input: { requestId: string; revisionId: string; preferences: CounterPreferences };
    output: ClientRequestView;
  };
  'client.withdraw': {
    role: 'client';
    input: { requestId: string; revisionId: string | null };
    output: ClientRequestView;
  };
}

export type OperationName = keyof ApiContract;
export type OperationInput<K extends OperationName> = ApiContract[K]['input'];
export type OperationOutput<K extends OperationName> = ApiContract[K]['output'];

/** Required role per operation, for the server-side check (N1). */
export const OPERATION_ROLES: { [K in OperationName]: ApiContract[K]['role'] } = {
  'provider.getWorkspace': 'provider',
  'provider.beginReview': 'provider',
  'provider.publishRevision': 'provider',
  'provider.confirmOption': 'provider',
  'provider.applyChangeSet': 'provider',
  'client.getRequest': 'client',
  'client.submitRequest': 'client',
  'client.acceptOption': 'client',
  'client.counter': 'client',
  'client.withdraw': 'client',
};
