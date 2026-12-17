// Atlas sample (User Guide §01, PRD T1, Team Pack A6). Fictional data, USD.
// Numbers come from Sela-Combined.html: remaining hours as of Dec 15 and the
// planned daily burn per skill, 2 spare hours per skill, $100/hour extra
// capacity, Payment audit protected, request of 16 backend + 8 frontend hours.
//
// Sample assumptions (not stated in the specs):
// - Year 2026. The demo counts every day Dec 15-23 as a working day, so the
//   fictional provider calendar does too.
// - Time zone America/New_York.
// - Purchasable hours equal the requested hours per skill; the demo has no cap.
import type {
  Baseline,
  CapacityPlan,
  ChangeRequest,
  Consent,
  Deliverable,
  Execution,
  IssueEffort,
  IssueSnapshot,
  OfferRevision,
} from '../shared/types.ts';
import type { ProviderRequestView } from '../shared/api.ts';

const SOURCE = { id: '10001', name: 'Launch Dec 23', releaseDate: '2026-12-23' };
const LATER = { id: '10002', name: 'Next', releaseDate: null };
const usd = (dollars: number) => ({ currency: 'USD', minor: dollars * 100 });

export const ATLAS_WORKING_DAYS = [
  '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19',
  '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23',
];

/** [issueKey, name, backend remaining, frontend remaining, backend/day, frontend/day] */
const JOBS: [string, string, number, number, number, number][] = [
  ['AT-201', 'Saved filters', 10, 4, 2, 1],
  ['AT-202', 'Usage insights', 12, 6, 2, 1],
  ['AT-203', 'Team avatars', 2, 8, 1, 1],
  ['AT-204', 'Bulk import', 8, 2, 1, 1],
  ['AT-205', 'Custom themes', 0, 6, 0, 1],
  ['AT-206', 'Email digests', 6, 4, 1, 1],
  ['AT-207', 'Payment audit', 12, 6, 1, 1],
];
export const REQUESTED_ISSUE = 'AT-208';

function schedule(backend: number, frontend: number, bPerDay: number, fPerDay: number) {
  const out = [];
  for (let i = 0; i < ATLAS_WORKING_DAYS.length; i++) {
    const b = Math.max(0, Math.min(bPerDay, backend - bPerDay * i));
    const f = Math.max(0, Math.min(fPerDay, frontend - fPerDay * i));
    if (b || f) out.push({ date: ATLAS_WORKING_DAYS[i], hours: { backend: b, frontend: f } });
  }
  return out;
}

const issues: IssueSnapshot[] = [
  ...JOBS.map(([key, name]) => ({
    issueKey: key,
    summary: name,
    statusCategory: 'in_progress' as const,
    fixVersionIds: [SOURCE.id],
    dependsOn: [],
    access: 'readable' as const,
  })),
  {
    issueKey: REQUESTED_ISSUE,
    summary: 'Advanced reports',
    statusCategory: 'todo',
    fixVersionIds: [],
    dependsOn: [],
    access: 'readable',
  },
];

const deliverables: Deliverable[] = [
  ...JOBS.map(([key, name]) => ({
    id: `D-${key.slice(3)}`,
    name,
    issueKeys: [key],
    releaseId: SOURCE.id,
    status: 'in_progress' as const,
  })),
  { id: 'D-208', name: 'Advanced reports', issueKeys: [REQUESTED_ISSUE], releaseId: null, status: 'planned' },
];

const baseline: Baseline = {
  id: 'BL-AT-1',
  version: 1,
  mode: 'sample',
  siteId: 'sample-site',
  projectKey: 'AT',
  projectName: 'Atlas',
  sourceRelease: SOURCE,
  laterRelease: LATER,
  targetDate: '2026-12-23',
  timeZone: 'America/New_York',
  observedAt: '2026-12-15T09:00:00-05:00',
  issues,
  deliverables,
  agreedPrice: null,
};

const efforts: IssueEffort[] = JOBS.map(([key, , b, f, bd, fd]) => ({
  issueKey: key,
  remainingHours: { backend: b, frontend: f },
  schedule: schedule(b, f, bd, fd),
  cancellationHours: { backend: 0, frontend: 0 },
}));

const capacityPlan: CapacityPlan = {
  id: 'CP-AT-1',
  baselineId: baseline.id,
  baselineVersion: baseline.version,
  asOf: '2026-12-15',
  workingDays: ATLAS_WORKING_DAYS,
  skills: ['backend', 'frontend'],
  spareHours: { backend: 2, frontend: 2 },
  rates: { backend: usd(100), frontend: usd(100) },
  purchasableHours: { backend: 16, frontend: 8 },
  budgetCap: usd(0),
  currency: 'USD',
  providerLocks: ['AT-207'],
  requested: { issueKey: REQUESTED_ISSUE, hours: { backend: 16, frontend: 8 } },
  issues: efforts,
  overrides: [],
  internalNotes: ['Margin on Atlas is thin; keep spare backend time for the payment audit.'],
};

const request: ChangeRequest = {
  id: 'REQ-ATLAS-1',
  mode: 'sample',
  siteId: baseline.siteId,
  projectKey: baseline.projectKey,
  baselineId: baseline.id,
  baselineVersion: baseline.version,
  sourceReleaseId: SOURCE.id,
  clientAccountId: 'sample-client-maya',
  clientDisplayName: 'Maya',
  desiredOutcome: 'Add advanced reports by Dec 23 and keep our budget. Payment audit has to stay.',
  desiredDate: '2026-12-23',
  clientLocks: [],
  state: 'Negotiating',
  createdAt: '2026-12-15T09:30:00-05:00',
  currentRevisionId: 'REV-ATLAS-1',
};

const move = (issueKey: string) => ({ issueKey, field: 'fixVersions' as const, from: [SOURCE.id], to: [LATER.id] });
const addRequested = { issueKey: REQUESTED_ISSUE, field: 'fixVersions' as const, from: [], to: [SOURCE.id] };

/** Dec 18 offer: defer four features for $0 extra (User Guide step 2-4, A6). */
const revision1: OfferRevision = {
  revisionId: 'REV-ATLAS-1',
  requestId: request.id,
  version: 1,
  state: 'Published',
  baselineId: baseline.id,
  baselineVersion: baseline.version,
  capacityPlanId: capacityPlan.id,
  decisionDay: '2026-12-18',
  modelInputs: capacityPlan,
  currency: 'USD',
  options: [
    {
      optionId: 'OPT-ATLAS-1-A',
      label: 'Add advanced reports and move four features to Next',
      addedDeliverableIds: ['D-208'],
      deferredDeliverableIds: ['D-202', 'D-204', 'D-205', 'D-206'],
      issueChanges: [addRequested, move('AT-202'), move('AT-204'), move('AT-205'), move('AT-206')],
      recoveredHours: { backend: 14, frontend: 7 },
      spareHoursUsed: { backend: 2, frontend: 2 },
      remainingDeficit: { backend: 0, frontend: 0 },
      addedCost: usd(0),
      capacityOnly: true,
      scoped: false,
      customerPrice: usd(0),
      deliveryDate: '2026-12-23',
      assumptions: [
        'Usage insights, Bulk import, Custom themes and Email digests move to the Next release.',
        'Payment audit stays in the launch.',
      ],
      exceptions: [],
    },
  ],
  validUntil: null,
  createdAt: '2026-12-18T09:00:00-05:00',
  publishedAt: '2026-12-18T10:00:00-05:00',
  supersededBy: null,
  internalNotes: ['Zero-cost swap uses all spare backend time.'],
};

/**
 * Dec 19 re-search (PRD T1, A6 "check the alternative independently"): a
 * different scope that is 2 backend hours short, $200 internal cost. Draft:
 * only the provider can set its price.
 */
export function atlasRevision2Draft(): OfferRevision {
  return structuredClone({
    ...revision1,
    revisionId: 'REV-ATLAS-2',
    version: 2,
    state: 'Draft',
    decisionDay: '2026-12-19',
    options: [
      {
        optionId: 'OPT-ATLAS-2-A',
        label: 'Add advanced reports, move five features and buy 2 backend hours',
        addedDeliverableIds: ['D-208'],
        deferredDeliverableIds: ['D-201', 'D-202', 'D-203', 'D-204', 'D-206'],
        issueChanges: [addRequested, move('AT-201'), move('AT-202'), move('AT-203'), move('AT-204'), move('AT-206')],
        recoveredHours: { backend: 12, frontend: 6 },
        spareHoursUsed: { backend: 2, frontend: 2 },
        remainingDeficit: { backend: 2, frontend: 0 },
        addedCost: usd(200),
        capacityOnly: true,
        scoped: false,
        customerPrice: null,
        deliveryDate: '2026-12-23',
        assumptions: [],
        exceptions: [],
      },
    ],
    createdAt: '2026-12-19T09:00:00-05:00',
    publishedAt: null,
    internalNotes: ['Dec 18 offer is 4 backend and 2 frontend hours short on Dec 19.'],
  });
}

/** Provider view of the Dec 18 published offer. Fresh copy per call (sample reset). */
export function atlasProviderView(): ProviderRequestView {
  return structuredClone({
    baseline,
    capacityPlan,
    request,
    revisions: [revision1],
    consents: [],
    execution: null,
  });
}

/** Immediate acceptance path (User Guide step 5): both consents on revision 1. */
export function atlasConsents(): Consent[] {
  return [
    {
      id: 'CON-1',
      actorAccountId: request.clientAccountId,
      role: 'client',
      requestId: request.id,
      revisionId: revision1.revisionId,
      optionId: 'OPT-ATLAS-1-A',
      action: 'accept',
      expectedRevisionState: 'Published',
      at: '2026-12-18T11:00:00-05:00',
      counter: null,
    },
    {
      id: 'CON-2',
      actorAccountId: 'sample-provider-freelancer',
      role: 'provider',
      requestId: request.id,
      revisionId: revision1.revisionId,
      optionId: 'OPT-ATLAS-1-A',
      action: 'confirm',
      expectedRevisionState: 'Accepted',
      at: '2026-12-18T11:15:00-05:00',
      counter: null,
    },
  ];
}

/** Verified sample execution of revision 1 (sample writes only). */
export function atlasExecutionVerified(): Execution {
  const changes = revision1.options[0].issueChanges;
  return structuredClone({
    operationId: 'OP-ATLAS-1',
    mode: 'sample' as const,
    requestId: request.id,
    revisionId: revision1.revisionId,
    optionId: 'OPT-ATLAS-1-A',
    state: 'Verified' as const,
    expectedChanges: changes,
    observed: changes.map((c) => ({
      issueKey: c.issueKey,
      observedFixVersionIds: c.to,
      matches: true,
      readAt: '2026-12-18T11:20:00-05:00',
    })),
    attempts: [
      {
        attempt: 1,
        startedAt: '2026-12-18T11:16:00-05:00',
        results: changes.map((c) => ({ issueKey: c.issueKey, outcome: 'saved' as const, message: null })),
      },
    ],
    outstandingDeficit: { backend: 0, frontend: 0 },
    staffingConfirmed: true,
  });
}
