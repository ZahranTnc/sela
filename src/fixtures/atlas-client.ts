// Redacted client fixture for the Atlas Dec 18 offer. Written out by hand so
// UI owners can read it; test/fixtures.test.ts checks it equals
// toClientView(atlasProviderView()).
import type { ClientRequestView } from '../shared/api.ts';

const milestone = (id: string, name: string) => ({
  deliverableId: id,
  name,
  releaseName: 'Launch Dec 23',
  status: 'in_progress' as const,
});

export const atlasClientView: ClientRequestView = {
  mode: 'sample',
  requestId: 'REQ-ATLAS-1',
  projectName: 'Atlas',
  clientDisplayName: 'Maya',
  desiredOutcome: 'Add advanced reports by Dec 23 and keep our budget. Payment audit has to stay.',
  desiredDate: '2026-12-23',
  clientLocks: [],
  requestState: 'Negotiating',
  status: 'Offer ready',
  lastAgreed: {
    releaseName: 'Launch Dec 23',
    targetDate: '2026-12-23',
    price: null,
    milestones: [
      milestone('D-201', 'Saved filters'),
      milestone('D-202', 'Usage insights'),
      milestone('D-203', 'Team avatars'),
      milestone('D-204', 'Bulk import'),
      milestone('D-205', 'Custom themes'),
      milestone('D-206', 'Email digests'),
      milestone('D-207', 'Payment audit'),
    ],
  },
  offer: {
    revisionId: 'REV-ATLAS-1',
    version: 1,
    state: 'Published',
    currency: 'USD',
    validUntil: null,
    options: [
      {
        optionId: 'OPT-ATLAS-1-A',
        label: 'Add advanced reports and move four features to Next',
        added: [{ deliverableId: 'D-208', name: 'Advanced reports' }],
        deferred: [
          { deliverableId: 'D-202', name: 'Usage insights', toReleaseName: 'Next' },
          { deliverableId: 'D-204', name: 'Bulk import', toReleaseName: 'Next' },
          { deliverableId: 'D-205', name: 'Custom themes', toReleaseName: 'Next' },
          { deliverableId: 'D-206', name: 'Email digests', toReleaseName: 'Next' },
        ],
        customerPrice: { currency: 'USD', minor: 0 },
        deliveryDate: '2026-12-23',
        assumptions: [
          'Usage insights, Bulk import, Custom themes and Email digests move to the Next release.',
          'Payment audit stays in the launch.',
        ],
      },
    ],
  },
};
