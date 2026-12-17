// Sample mode isolation (SRS §01, PRD §04, N1, T8): sample writes go to a
// local copy and can never reach the live Jira writer, and sample records are
// refused by the live path.
import type { Baseline, DataMode, IssueChange, IssueSnapshot } from './types.ts';

export interface WriteOutcome {
  issueKey: string;
  outcome: 'saved' | 'failed' | 'timeout';
  message: string | null;
}

/** Port for release edits. The live implementation belongs to the Forge integration. */
export interface JiraWriter {
  applyIssueChange(change: IssueChange): Promise<WriteOutcome>;
  readIssue(issueKey: string): Promise<IssueSnapshot | null>;
}

export class SampleWriteBlockedError extends Error {
  readonly code = 'SAMPLE_WRITE_BLOCKED';
}

/** Writer over a private deep copy of a sample baseline. Reset by creating a new one. */
export function createSampleWriter(baseline: Baseline): JiraWriter & { issues(): IssueSnapshot[] } {
  if (baseline.mode !== 'sample') throw new SampleWriteBlockedError('Sample writer needs sample data');
  const issues: IssueSnapshot[] = structuredClone(baseline.issues);
  return {
    async applyIssueChange(change) {
      const issue = issues.find((i) => i.issueKey === change.issueKey);
      if (!issue) return { issueKey: change.issueKey, outcome: 'failed', message: 'Issue not in sample' };
      issue.fixVersionIds = [...change.to];
      return { issueKey: change.issueKey, outcome: 'saved', message: null };
    },
    async readIssue(issueKey) {
      const issue = issues.find((i) => i.issueKey === issueKey);
      return issue ? structuredClone(issue) : null;
    },
    issues: () => structuredClone(issues),
  };
}

/** Wraps the live writer so it refuses any sample-tagged record or context. */
export function guardLiveWriter(live: JiraWriter, ctxMode: DataMode, ...records: { mode: DataMode }[]): JiraWriter {
  const blocked = ctxMode === 'sample' || records.some((r) => r.mode === 'sample');
  const refuse = (): never => {
    throw new SampleWriteBlockedError('Sample data cannot reach the live Jira writer');
  };
  return {
    applyIssueChange: (change) => (blocked ? refuse() : live.applyIssueChange(change)),
    readIssue: (key) => (blocked ? refuse() : live.readIssue(key)),
  };
}

/** Picks the writer for a context. Sample mode never references the live writer. */
export function writerFor(
  ctxMode: DataMode,
  sample: JiraWriter,
  live: JiraWriter | null,
  ...records: { mode: DataMode }[]
): JiraWriter {
  if (ctxMode === 'sample') return sample;
  if (!live) throw new Error('Live writer not configured');
  return guardLiveWriter(live, ctxMode, ...records);
}
