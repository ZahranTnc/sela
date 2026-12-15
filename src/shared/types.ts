// Shared records for Sela (SRS §06 CD01). Plain TypeScript, no Forge imports.
// Provider-only records are marked "Internal". The client never receives them;
// see src/shared/api.ts for the client-safe view types.

/** ISO date, e.g. "2026-12-18". Interpreted in the baseline's time zone. */
export type IsoDate = string;
/** ISO date-time with offset, e.g. "2026-12-18T09:00:00-05:00". */
export type IsoDateTime = string;
/** Specialty used for capacity, e.g. "backend". One key set per project. */
export type Skill = string;
/** Hours, or null when unknown. Unknown never becomes zero (F1, N4). */
export type Hours = number | null;
export type SkillHours = Record<Skill, Hours>;

/** ISO 4217 code. One currency per proposal (SRS §04). */
export type CurrencyCode = string;
/** Money in integer minor units (cents for USD) to avoid float rounding. */
export interface Money {
  currency: CurrencyCode;
  minor: number;
}

/** "sample" data must never reach the live Jira writer (SRS §01, N1). */
export type DataMode = 'sample' | 'live';

export interface ReleaseRef {
  id: string;
  name: string;
  releaseDate: IsoDate | null;
}

export interface IssueSnapshot {
  issueKey: string;
  summary: string;
  statusCategory: 'todo' | 'in_progress' | 'done';
  fixVersionIds: string[];
  /** Issue keys this issue depends on (F2). */
  dependsOn: string[];
  /** restricted / unknown links stay visible (F1). */
  access: 'readable' | 'restricted' | 'unknown';
}

/** A customer-facing deliverable mapped to its Jira issues (SRS §08 F1, F2, F4). */
export interface Deliverable {
  id: string;
  /** Plain-language name shown to the client. */
  name: string;
  /** Internal mapping. Never sent to the client. */
  issueKeys: string[];
  /** null for requested work that is not in any release yet. */
  releaseId: string | null;
  status: 'planned' | 'in_progress' | 'done';
}

/** Baseline: last agreed release and terms. Jira owns live issue values. */
export interface Baseline {
  id: string;
  version: number;
  mode: DataMode;
  siteId: string;
  projectKey: string;
  projectName: string;
  sourceRelease: ReleaseRef;
  laterRelease: ReleaseRef;
  targetDate: IsoDate;
  timeZone: string;
  observedAt: IsoDateTime;
  issues: IssueSnapshot[];
  deliverables: Deliverable[];
  /** Last agreed customer price for the release; null when not recorded. */
  agreedPrice: Money | null;
}

export interface ScheduledWork {
  date: IsoDate;
  hours: Record<Skill, number>;
}

export interface IssueEffort {
  issueKey: string;
  /** Remaining hours by skill as of capacityPlan.asOf. */
  remainingHours: SkillHours;
  /** Planned consumption by working day; null means no schedule (F3, T6). */
  schedule: ScheduledWork[] | null;
  cancellationHours: Record<Skill, number>;
}

/** Provider-confirmed change of an imported or default value. Keeps the original. */
export interface Override {
  path: string;
  originalValue: unknown;
  value: unknown;
  confirmedBy: string;
  confirmedAt: IsoDateTime;
}

/** Internal. Capacity plan: hours by skill, schedule, spare, rates, budget. */
export interface CapacityPlan {
  id: string;
  baselineId: string;
  baselineVersion: number;
  asOf: IsoDate;
  /** Provider-confirmed working calendar; null hides intervention dates (T6). */
  workingDays: IsoDate[] | null;
  skills: Skill[];
  spareHours: SkillHours;
  /** Marginal rate per hour; null hides money values (T6). */
  rates: Record<Skill, Money | null>;
  /** Hours that can be bought in time per skill; 0 prohibits purchases (T3). */
  purchasableHours: SkillHours;
  /** Extra internal spend allowed; zero gives the last free day (SRS §04). */
  budgetCap: Money | null;
  currency: CurrencyCode;
  /** Items the provider marked as must-remain (F2). */
  providerLocks: string[];
  /** The provider's estimate for the requested work. */
  requested: { issueKey: string; hours: SkillHours };
  issues: IssueEffort[];
  overrides: Override[];
  internalNotes: string[];
}

export type RequestState =
  | 'Submitted'
  | 'Estimating'
  | 'Negotiating'
  | 'Withdrawn'
  | 'Agreed'
  | 'Resolved';

export interface ChangeRequest {
  id: string;
  mode: DataMode;
  siteId: string;
  projectKey: string;
  baselineId: string;
  baselineVersion: number;
  /** Release the request targets; one active request per source release. */
  sourceReleaseId: string;
  clientAccountId: string;
  clientDisplayName: string;
  desiredOutcome: string;
  desiredDate: IsoDate | null;
  /** Deliverable ids the client asked to keep (F5, UC2). */
  clientLocks: string[];
  state: RequestState;
  createdAt: IsoDateTime;
  currentRevisionId: string | null;
}

export type RevisionState =
  | 'Draft'
  | 'Published'
  | 'Accepted'
  | 'Countered'
  | 'Withdrawn'
  | 'Expired'
  | 'Confirmed'
  | 'Stale';

/** One exact Jira edit. The live pilot edits single-version items only (PRD §04). */
export interface IssueChange {
  issueKey: string;
  field: 'fixVersions';
  from: string[];
  to: string[];
}

export interface OfferOption {
  /** Stable for the life of the revision (SRS §01 Offer). */
  optionId: string;
  label: string;
  addedDeliverableIds: string[];
  deferredDeliverableIds: string[];
  issueChanges: IssueChange[];
  // Internal model results (F4).
  recoveredHours: SkillHours;
  spareHoursUsed: SkillHours;
  /** Shortfall by skill after deferrals and spare hours; addedCost prices buying it. */
  remainingDeficit: SkillHours;
  /** Internal cost; null when a rate is missing (T6). Never the client price. */
  addedCost: Money | null;
  capacityOnly: boolean;
  scoped: boolean;
  // Public terms (F8). customerPrice is null until the provider sets it (D4).
  customerPrice: Money | null;
  deliveryDate: IsoDate;
  assumptions: string[];
  exceptions: string[];
}

/** Offer revision. Immutable once published (F6). */
export interface OfferRevision {
  revisionId: string;
  requestId: string;
  version: number;
  state: RevisionState;
  baselineId: string;
  baselineVersion: number;
  capacityPlanId: string;
  /** Working day the model was evaluated for. */
  decisionDay: IsoDate;
  /** Snapshot of model inputs used for this revision; compared before writes. */
  modelInputs: CapacityPlan;
  currency: CurrencyCode;
  options: OfferOption[];
  /** Explicit expiry, distinct from the forecast (SRS §04). */
  validUntil: IsoDateTime | null;
  createdAt: IsoDateTime;
  publishedAt: IsoDateTime | null;
  supersededBy: string | null;
  internalNotes: string[];
}

export type ConsentAction = 'accept' | 'confirm' | 'counter' | 'withdraw';

export interface CounterPreferences {
  addLocks: string[];
  budget: Money | null;
  laterDate: IsoDate | null;
  note: string | null;
}

/** Consent: each party recorded independently (F6). */
export interface Consent {
  id: string;
  actorAccountId: string;
  role: 'client' | 'provider';
  requestId: string;
  revisionId: string;
  /** null for counter or withdraw that do not pick an option. */
  optionId: string | null;
  action: ConsentAction;
  /** Revision state the actor saw; checked with the id (SRS §05). */
  expectedRevisionState: RevisionState;
  at: IsoDateTime;
  /** A counter carries preferences, never a write instruction (SRS §03). */
  counter: CounterPreferences | null;
}

export type ExecutionState =
  | 'Pending'
  | 'Applying'
  | 'Checking'
  | 'Failed'
  | 'Partial'
  | 'Unknown'
  | 'Reconciling'
  | 'Verified';

export interface ObservedResult {
  issueKey: string;
  observedFixVersionIds: string[] | null;
  /** null when the issue could not be read back. */
  matches: boolean | null;
  readAt: IsoDateTime;
}

export interface WriteAttempt {
  attempt: number;
  startedAt: IsoDateTime;
  results: {
    issueKey: string;
    outcome: 'saved' | 'failed' | 'timeout' | 'skipped_verified';
    message: string | null;
  }[];
}

/** Internal. Execution of one accepted option, identified by operationId. */
export interface Execution {
  operationId: string;
  mode: DataMode;
  requestId: string;
  revisionId: string;
  optionId: string;
  state: ExecutionState;
  expectedChanges: IssueChange[];
  observed: ObservedResult[];
  attempts: WriteAttempt[];
  outstandingDeficit: SkillHours;
  staffingConfirmed: boolean;
}
