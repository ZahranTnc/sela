import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atlasProviderView } from '../src/fixtures/atlas.ts';
import { createSampleWriter, guardLiveWriter, writerFor, type JiraWriter } from '../src/shared/sample-mode.ts';

function spyWriter() {
  const calls: string[] = [];
  const writer: JiraWriter = {
    async applyIssueChange(change) {
      calls.push(`write ${change.issueKey}`);
      return { issueKey: change.issueKey, outcome: 'saved', message: null };
    },
    async readIssue(key) {
      calls.push(`read ${key}`);
      return null;
    },
  };
  return { writer, calls };
}

test('sample writes cannot reach Jira', async () => {
  const view = atlasProviderView();
  const live = spyWriter();
  const sample = createSampleWriter(view.baseline);
  const writer = writerFor('sample', sample, live.writer, view.baseline);
  for (const change of view.revisions[0].options[0].issueChanges) {
    assert.equal((await writer.applyIssueChange(change)).outcome, 'saved');
  }
  assert.deepEqual(live.calls, []);
  assert.deepEqual((await writer.readIssue('AT-202'))?.fixVersionIds, ['10002']);
  assert.deepEqual((await writer.readIssue('AT-208'))?.fixVersionIds, ['10001']);
  // The fixture itself is untouched, so a restart resets the sample.
  assert.deepEqual(atlasProviderView().baseline.issues.find((i) => i.issueKey === 'AT-202')?.fixVersionIds, ['10001']);
});

test('live mode refuses sample records before calling Jira', async () => {
  const view = atlasProviderView();
  const live = spyWriter();
  const writer = writerFor('live', createSampleWriter(view.baseline), live.writer, view.baseline, view.request);
  const change = view.revisions[0].options[0].issueChanges[0];
  assert.throws(() => writer.applyIssueChange(change), { code: 'SAMPLE_WRITE_BLOCKED' });
  assert.throws(() => writer.readIssue('AT-202'), { code: 'SAMPLE_WRITE_BLOCKED' });
  assert.deepEqual(live.calls, []);
});

test('a sample context blocks the live writer even with live records', () => {
  const live = spyWriter();
  const guarded = guardLiveWriter(live.writer, 'sample', { mode: 'live' });
  assert.throws(() => guarded.readIssue('X-1'), { code: 'SAMPLE_WRITE_BLOCKED' });
  assert.deepEqual(live.calls, []);
});

test('the sample writer refuses live data', () => {
  const view = atlasProviderView();
  view.baseline.mode = 'live';
  assert.throws(() => createSampleWriter(view.baseline), { code: 'SAMPLE_WRITE_BLOCKED' });
});

test('live context with live records passes through to the writer', async () => {
  const live = spyWriter();
  const writer = writerFor('live', spyWriter().writer, live.writer, { mode: 'live' });
  await writer.readIssue('X-1');
  assert.deepEqual(live.calls, ['read X-1']);
});
